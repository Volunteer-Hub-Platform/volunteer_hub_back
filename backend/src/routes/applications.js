import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { HttpError, parseId, parseInput } from "../errors.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.post(
  "/activities/:activityId/applications",
  requireAuth,
  requireRole("volunteer"),
  async (request, response) => {
    const activityId = parseId(request.params.activityId);
    const client = await pool.connect();

    let application;
    try {
      await client.query("BEGIN");
      const activity = await client.query(
        `SELECT id, volunteers_needed
         FROM activities
         WHERE id = $1 AND status = 'published' AND event_date >= CURRENT_DATE
           AND EXISTS (
             SELECT 1
             FROM organizations o
             JOIN users owner ON owner.id = o.user_id
             WHERE o.id = activities.organization_id AND owner.is_active
           )
         FOR UPDATE`,
        [activityId]
      );

      if (!activity.rowCount) throw new HttpError(404, "Activity not found or no longer open");

      const count = await client.query(
        `SELECT COUNT(*)::int AS total
         FROM applications
         WHERE activity_id = $1 AND status IN ('pending', 'approved')`,
        [activityId]
      );

      if (count.rows[0].total >= activity.rows[0].volunteers_needed) {
        throw new HttpError(409, "This activity has reached its volunteer limit");
      }

      const inserted = await client.query(
        `INSERT INTO applications (activity_id, volunteer_id)
         VALUES ($1, $2)
         RETURNING id, activity_id AS "activityId", volunteer_id AS "volunteerId",
                   status, created_at AS "createdAt"`,
        [activityId, request.user.id]
      );
      application = inserted.rows[0];
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    response.status(201).json({ application });
  }
);

router.get("/applications/me", requireAuth, requireRole("volunteer"), async (request, response) => {
  const result = await pool.query(
    `SELECT ap.id, ap.status, ap.volunteer_hours AS "volunteerHours",
            ap.created_at AS "createdAt",
            a.id AS "activityId", a.title, a.event_date AS date,
            a.location, o.name AS ngo
     FROM applications ap
     JOIN activities a ON a.id = ap.activity_id
     JOIN organizations o ON o.id = a.organization_id
     WHERE ap.volunteer_id = $1
     ORDER BY a.event_date DESC`,
    [request.user.id]
  );
  response.json({ applications: result.rows });
});

router.get("/ngo/applications", requireAuth, requireRole("ngo"), async (request, response) => {
  const result = await pool.query(
    `SELECT ap.id, ap.status, ap.volunteer_hours AS "volunteerHours",
            ap.created_at AS "createdAt",
            a.id AS "activityId", a.title AS "activityTitle",
            u.id AS "volunteerId", u.name AS "volunteerName", u.email AS "volunteerEmail"
     FROM applications ap
     JOIN activities a ON a.id = ap.activity_id
     JOIN organizations o ON o.id = a.organization_id
     JOIN users u ON u.id = ap.volunteer_id
     WHERE o.user_id = $1
     ORDER BY ap.created_at DESC`,
    [request.user.id]
  );
  response.json({ applications: result.rows });
});

router.patch(
  "/ngo/applications/:applicationId",
  requireAuth,
  requireRole("ngo"),
  async (request, response) => {
    const applicationId = parseId(request.params.applicationId);
    const { status, volunteerHours } = parseInput(
      z.object({
        status: z.enum(["pending", "approved", "rejected", "completed"]),
        volunteerHours: z.coerce.number().int().min(0).max(24).optional()
      }),
      request.body
    );
    const result = await pool.query(
      `UPDATE applications AS ap
       SET status = $3, volunteer_hours = COALESCE($4, ap.volunteer_hours)
       FROM activities AS a, organizations AS o
       WHERE ap.id = $1 AND ap.activity_id = a.id
         AND a.organization_id = o.id AND o.user_id = $2
       RETURNING ap.id, ap.status`,
      [applicationId, request.user.id, status, volunteerHours ?? null]
    );

    if (!result.rowCount) throw new HttpError(404, "Application not found");
    response.json({ application: result.rows[0] });
  }
);

export default router;
