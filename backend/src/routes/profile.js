import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { parseInput } from "../errors.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  location: z.string().trim().max(200).optional()
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update");

router.get("/", requireAuth, async (request, response) => {
  let organization = null;
  if (request.user.role === "ngo") {
    const result = await pool.query(
      `SELECT id, name, location, description, website
       FROM organizations
       WHERE user_id = $1`,
      [request.user.id]
    );
    organization = result.rows[0] ?? null;
  }

  response.json({ user: request.user, organization });
});

router.patch("/", requireAuth, async (request, response) => {
  const input = parseInput(profileSchema, request.body);
  const name = input.name ?? request.user.name;
  const location = input.location ?? request.user.location;
  const result = await pool.query(
    `UPDATE users
     SET name = $2, location = $3, updated_at = NOW()
     WHERE id = $1
     RETURNING id, name, email, role, location`,
    [request.user.id, name, location]
  );

  if (request.user.role === "ngo" && input.location !== undefined) {
    await pool.query(
      `UPDATE organizations SET location = $2 WHERE user_id = $1`,
      [request.user.id, input.location]
    );
  }

  response.json({ user: result.rows[0] });
});

export default router;
