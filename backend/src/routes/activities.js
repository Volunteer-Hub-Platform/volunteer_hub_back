import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { HttpError, parseId, parseInput } from "../errors.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

const dateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "Expected a valid date in YYYY-MM-DD format");

const activityFields = {
  title: z.string().trim().min(3).max(180),
  category: z.string().trim().min(2).max(80),
  date: dateSchema,
  location: z.string().trim().min(2).max(200),
  volunteersNeeded: z.coerce.number().int().min(1).max(10000),
  description: z.string().trim().min(10).max(10000)
};

const createActivitySchema = z.object(activityFields);
const updateActivitySchema = z.object(activityFields).partial().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one field to update"
);

const activitySelect = `
  SELECT a.id, a.title, a.category, a.event_date AS date, a.location,
         a.volunteers_needed AS "volunteersNeeded", a.description,
         a.status, o.name AS ngo,
         COUNT(ap.id) FILTER (WHERE ap.status IN ('pending', 'approved'))::int
           AS "registeredCount"
  FROM activities a
  JOIN organizations o ON o.id = a.organization_id
  LEFT JOIN applications ap ON ap.activity_id = a.id
`;

const activityGroupBy = `
  GROUP BY a.id, o.name
`;

router.get("/", async (request, response) => {
  const { q, category, location, date } = request.query;
  const filtersSchema = z.object({
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().max(80).optional(),
    location: z.string().trim().max(200).optional(),
    date: dateSchema.optional()
  });
  const filters = parseInput(filtersSchema, { q, category, location, date });
  const result = await pool.query(
    `${activitySelect}
     WHERE a.status = 'published'
       AND EXISTS (
         SELECT 1
         FROM users owner
         WHERE owner.id = o.user_id AND owner.is_active
       )
       AND ($1::text IS NULL OR
         (a.title || ' ' || o.name || ' ' || a.category || ' ' || a.location)
           ILIKE '%' || $1 || '%')
       AND ($2::text IS NULL OR a.category = $2)
       AND ($3::text IS NULL OR a.location = $3)
       AND ($4::date IS NULL OR a.event_date = $4)
     ${activityGroupBy}
     ORDER BY a.event_date, a.created_at DESC
     LIMIT 100`,
    [filters.q || null, filters.category || null, filters.location || null, filters.date || null]
  );
  response.json({ activities: result.rows });
});

router.get("/:activityId", async (request, response) => {
  const activityId = parseId(request.params.activityId);
  const result = await pool.query(
    `${activitySelect}
     WHERE a.id = $1 AND a.status = 'published'
       AND EXISTS (
         SELECT 1
         FROM organizations org
         JOIN users owner ON owner.id = org.user_id
         WHERE org.id = a.organization_id AND owner.is_active
       )
     ${activityGroupBy}`,
    [activityId]
  );

  if (!result.rowCount) throw new HttpError(404, "Activity not found");
  response.json({ activity: result.rows[0] });
});

router.get("/ngo/mine", requireAuth, requireRole("ngo"), async (request, response) => {
  const result = await pool.query(
    `${activitySelect}
     JOIN organizations owner_org ON owner_org.id = a.organization_id
     WHERE owner_org.user_id = $1
     ${activityGroupBy}
     ORDER BY a.event_date, a.created_at DESC`,
    [request.user.id]
  );
  response.json({ activities: result.rows });
});

router.post("/", requireAuth, requireRole("ngo"), async (request, response) => {
  const input = parseInput(createActivitySchema, request.body);
  const result = await pool.query(
    `INSERT INTO activities
       (organization_id, title, category, event_date, location,
        volunteers_needed, description)
     SELECT id, $2, $3, $4, $5, $6, $7
     FROM organizations
     WHERE user_id = $1
     RETURNING id, title, category, event_date AS date, location,
               volunteers_needed AS "volunteersNeeded", description, status`,
    [
      request.user.id,
      input.title,
      input.category,
      input.date,
      input.location,
      input.volunteersNeeded,
      input.description
    ]
  );

  if (!result.rowCount) throw new HttpError(403, "NGO organization profile not found");
  response.status(201).json({ activity: result.rows[0] });
});

router.patch("/:activityId", requireAuth, requireRole("ngo"), async (request, response) => {
  const activityId = parseId(request.params.activityId);
  const input = parseInput(updateActivitySchema, request.body);
  const fields = {
    title: "title",
    category: "category",
    date: "event_date",
    location: "location",
    volunteersNeeded: "volunteers_needed",
    description: "description"
  };
  const values = [activityId, request.user.id];
  const updates = Object.entries(input).map(([key, value]) => {
    values.push(value);
    return `${fields[key]} = $${values.length}`;
  });
  const result = await pool.query(
    `UPDATE activities AS a
     SET ${updates.join(", ")}, updated_at = NOW()
     FROM organizations AS o
     WHERE a.id = $1 AND a.organization_id = o.id AND o.user_id = $2
     RETURNING a.id, a.title, a.category, a.event_date AS date, a.location,
               a.volunteers_needed AS "volunteersNeeded", a.description, a.status`,
    values
  );

  if (!result.rowCount) throw new HttpError(404, "Activity not found");
  response.json({ activity: result.rows[0] });
});

router.delete("/:activityId", requireAuth, requireRole("ngo"), async (request, response) => {
  const activityId = parseId(request.params.activityId);
  const result = await pool.query(
    `UPDATE activities AS a
     SET status = 'cancelled', updated_at = NOW()
     FROM organizations AS o
     WHERE a.id = $1 AND a.organization_id = o.id AND o.user_id = $2
     RETURNING a.id`,
    [activityId, request.user.id]
  );

  if (!result.rowCount) throw new HttpError(404, "Activity not found");
  response.sendStatus(204);
});

export default router;
