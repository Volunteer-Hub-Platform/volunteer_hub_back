import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

router.get("/", async (request, response) => {
  const result = await pool.query(
    `SELECT o.id, o.name, o.location, o.description, o.website,
            (o.verified_at IS NOT NULL) AS "isVerified",
            u.email,
            COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'published')::int
              AS "publishedActivityCount",
            COALESCE(
              ARRAY_AGG(DISTINCT a.category::text)
                FILTER (WHERE a.status = 'published' AND a.category IS NOT NULL),
              ARRAY[]::text[]
            ) AS categories
     FROM organizations o
     JOIN users u ON u.id = o.user_id
     LEFT JOIN activities a ON a.organization_id = o.id
     WHERE u.is_active
     GROUP BY o.id, u.email
     ORDER BY o.name`
  );
  response.json({ organizations: result.rows });
});

export default router;
