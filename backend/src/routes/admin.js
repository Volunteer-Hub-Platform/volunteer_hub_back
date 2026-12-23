import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { HttpError, parseId, parseInput } from "../errors.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth, requireRole("admin"));

router.get("/overview", async (request, response) => {
  const [users, organizations, activities, applications, messages] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE role = 'volunteer')::int AS volunteers,
              COUNT(*) FILTER (WHERE role = 'ngo')::int AS ngos,
              COUNT(*) FILTER (WHERE NOT is_active)::int AS inactive
       FROM users`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE verified_at IS NOT NULL)::int AS verified
       FROM organizations`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'published')::int AS published,
              COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled
       FROM activities`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
       FROM applications`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE handled_at IS NULL)::int AS unread
       FROM contact_messages`
    )
  ]);

  response.json({
    overview: {
      users: users.rows[0],
      organizations: organizations.rows[0],
      activities: activities.rows[0],
      applications: applications.rows[0],
      messages: messages.rows[0]
    }
  });
});

router.get("/users", async (request, response) => {
  const filters = parseInput(z.object({
    q: z.string().trim().max(120).optional(),
    role: z.enum(["volunteer", "ngo", "admin"]).optional()
  }), request.query);
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.location, u.is_active AS "isActive",
            (u.id = $3) AS "isCurrentUser",
            u.created_at AS "createdAt", o.name AS "organizationName"
     FROM users u
     LEFT JOIN organizations o ON o.user_id = u.id
     WHERE ($1::text IS NULL OR u.role = $1)
       AND ($2::text IS NULL OR
         (u.name || ' ' || u.email || ' ' || COALESCE(u.location, '') ||
          ' ' || COALESCE(o.name, '')) ILIKE '%' || $2 || '%')
     ORDER BY u.created_at DESC
     LIMIT 300`,
    [filters.role || null, filters.q || null, request.user.id]
  );
  response.json({ users: result.rows });
});

router.patch("/users/:userId", async (request, response) => {
  const userId = parseId(request.params.userId);
  const { isActive } = parseInput(z.object({ isActive: z.boolean() }), request.body);
  if (String(request.user.id) === userId && !isActive) {
    throw new HttpError(400, "You cannot deactivate your own admin account");
  }

  const client = await pool.connect();
  let user;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(724611)");
    const target = await client.query(
      "SELECT id, role, is_active FROM users WHERE id = $1 FOR UPDATE",
      [userId]
    );
    if (!target.rowCount) throw new HttpError(404, "User not found");

    if (target.rows[0].role === "admin" && target.rows[0].is_active && !isActive) {
      const activeAdmins = await client.query(
        "SELECT COUNT(*)::int AS total FROM users WHERE role = 'admin' AND is_active"
      );
      if (activeAdmins.rows[0].total <= 1) {
        throw new HttpError(409, "At least one active admin account must remain");
      }
    }

    const result = await client.query(
      `UPDATE users
       SET is_active = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING id, is_active AS "isActive"`,
      [userId, isActive]
    );
    user = result.rows[0];
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  response.json({ user });
});

router.get("/organizations", async (request, response) => {
  const filters = parseInput(z.object({ q: z.string().trim().max(120).optional() }), request.query);
  const result = await pool.query(
    `SELECT o.id, o.name, o.location, o.description, o.website,
            o.verified_at AS "verifiedAt", (o.verified_at IS NOT NULL) AS "isVerified",
            u.name AS "ownerName", u.email AS "ownerEmail",
            COUNT(DISTINCT a.id)::int AS "activityCount",
            COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'published')::int
              AS "publishedActivityCount"
     FROM organizations o
     JOIN users u ON u.id = o.user_id
     LEFT JOIN activities a ON a.organization_id = o.id
     WHERE ($1::text IS NULL OR
       (o.name || ' ' || u.name || ' ' || u.email || ' ' ||
        COALESCE(o.location, '')) ILIKE '%' || $1 || '%')
     GROUP BY o.id, u.name, u.email
     ORDER BY o.created_at DESC
     LIMIT 300`,
    [filters.q || null]
  );
  response.json({ organizations: result.rows });
});

router.patch("/organizations/:organizationId", async (request, response) => {
  const organizationId = parseId(request.params.organizationId);
  const { isVerified } = parseInput(z.object({ isVerified: z.boolean() }), request.body);
  const result = await pool.query(
    `UPDATE organizations
     SET verified_at = CASE WHEN $2 THEN COALESCE(verified_at, NOW()) ELSE NULL END
     WHERE id = $1
     RETURNING id, (verified_at IS NOT NULL) AS "isVerified",
               verified_at AS "verifiedAt"`,
    [organizationId, isVerified]
  );
  if (!result.rowCount) throw new HttpError(404, "Organization not found");
  response.json({ organization: result.rows[0] });
});

router.get("/activities", async (request, response) => {
  const filters = parseInput(z.object({
    q: z.string().trim().max(120).optional(),
    status: z.enum(["published", "cancelled", "completed"]).optional()
  }), request.query);
  const result = await pool.query(
    `SELECT a.id, a.title, a.category, a.event_date AS date, a.location,
            a.volunteers_needed AS "volunteersNeeded", a.status,
            o.name AS ngo,
            COUNT(ap.id) FILTER (WHERE ap.status IN ('pending', 'approved'))::int
              AS "registeredCount"
     FROM activities a
     JOIN organizations o ON o.id = a.organization_id
     LEFT JOIN applications ap ON ap.activity_id = a.id
     WHERE ($1::text IS NULL OR a.status = $1)
       AND ($2::text IS NULL OR
         (a.title || ' ' || a.category || ' ' || a.location || ' ' || o.name)
           ILIKE '%' || $2 || '%')
     GROUP BY a.id, o.name
     ORDER BY a.created_at DESC
     LIMIT 300`,
    [filters.status || null, filters.q || null]
  );
  response.json({ activities: result.rows });
});

router.patch("/activities/:activityId", async (request, response) => {
  const activityId = parseId(request.params.activityId);
  const { status } = parseInput(
    z.object({ status: z.enum(["published", "cancelled", "completed"]) }),
    request.body
  );
  const result = await pool.query(
    `UPDATE activities
     SET status = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING id, status`,
    [activityId, status]
  );
  if (!result.rowCount) throw new HttpError(404, "Activity not found");
  response.json({ activity: result.rows[0] });
});

router.get("/applications", async (request, response) => {
  const filters = parseInput(z.object({
    q: z.string().trim().max(120).optional(),
    status: z.enum(["pending", "approved", "rejected", "cancelled", "completed"]).optional()
  }), request.query);
  const result = await pool.query(
    `SELECT ap.id, ap.status, ap.volunteer_hours AS "volunteerHours",
            ap.created_at AS "createdAt", a.id AS "activityId",
            a.title AS "activityTitle", u.name AS "volunteerName",
            u.email AS "volunteerEmail", o.name AS ngo
     FROM applications ap
     JOIN activities a ON a.id = ap.activity_id
     JOIN organizations o ON o.id = a.organization_id
     JOIN users u ON u.id = ap.volunteer_id
     WHERE ($1::text IS NULL OR ap.status = $1)
       AND ($2::text IS NULL OR
         (u.name || ' ' || u.email || ' ' || a.title || ' ' || o.name)
           ILIKE '%' || $2 || '%')
     ORDER BY ap.created_at DESC
     LIMIT 300`,
    [filters.status || null, filters.q || null]
  );
  response.json({ applications: result.rows });
});

router.patch("/applications/:applicationId", async (request, response) => {
  const applicationId = parseId(request.params.applicationId);
  const input = parseInput(z.object({
    status: z.enum(["pending", "approved", "rejected", "cancelled", "completed"]),
    volunteerHours: z.number().int().min(0).max(24)
  }), request.body);
  const result = await pool.query(
    `UPDATE applications
     SET status = $2, volunteer_hours = $3
     WHERE id = $1
     RETURNING id, status, volunteer_hours AS "volunteerHours"`,
    [applicationId, input.status, input.volunteerHours]
  );
  if (!result.rowCount) throw new HttpError(404, "Application not found");
  response.json({ application: result.rows[0] });
});

router.get("/messages", async (request, response) => {
  const filters = parseInput(z.object({
    q: z.string().trim().max(120).optional(),
    status: z.enum(["unhandled", "handled"]).optional()
  }), request.query);
  const result = await pool.query(
    `SELECT id, full_name AS "fullName", email, subject, message,
            created_at AS "createdAt", handled_at AS "handledAt",
            (handled_at IS NOT NULL) AS "isHandled"
     FROM contact_messages
     WHERE ($1::text IS NULL OR
       (($1 = 'handled' AND handled_at IS NOT NULL) OR
        ($1 = 'unhandled' AND handled_at IS NULL) OR $1 NOT IN ('handled', 'unhandled')))
       AND ($2::text IS NULL OR
         (full_name || ' ' || email || ' ' || subject || ' ' || message)
           ILIKE '%' || $2 || '%')
     ORDER BY created_at DESC
     LIMIT 300`,
    [filters.status || null, filters.q || null]
  );
  response.json({ messages: result.rows });
});

router.patch("/messages/:messageId", async (request, response) => {
  const messageId = parseId(request.params.messageId);
  const { isHandled } = parseInput(z.object({ isHandled: z.boolean() }), request.body);
  const result = await pool.query(
    `UPDATE contact_messages
     SET handled_at = CASE WHEN $2 THEN COALESCE(handled_at, NOW()) ELSE NULL END
     WHERE id = $1
     RETURNING id, (handled_at IS NOT NULL) AS "isHandled",
               handled_at AS "handledAt"`,
    [messageId, isHandled]
  );
  if (!result.rowCount) throw new HttpError(404, "Contact message not found");
  response.json({ message: result.rows[0] });
});

export default router;
