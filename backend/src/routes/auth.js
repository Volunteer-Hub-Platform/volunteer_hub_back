import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../db.js";
import { HttpError, parseInput } from "../errors.js";
import { establishSession, requireAuth } from "../middleware/auth.js";

const router = Router();

const emailSchema = z.string().trim().email().max(254);
const passwordSchema = z.string().min(8).max(72);
const registerSchema = z.discriminatedUnion("role", [
  z.object({
    name: z.string().trim().min(2).max(120),
    email: emailSchema,
    password: passwordSchema,
    role: z.literal("volunteer"),
    location: z.string().trim().max(200).optional()
  }),
  z.object({
    name: z.string().trim().min(2).max(120),
    email: emailSchema,
    password: passwordSchema,
    role: z.literal("ngo"),
    organizationName: z.string().trim().min(2).max(160),
    location: z.string().trim().max(200).optional()
  })
]);

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(72)
});

const publicUser = ({ id, name, email, role, location }) => ({
  id,
  name,
  email,
  role,
  location
});

router.post("/register", async (request, response) => {
  const input = parseInput(registerSchema, request.body);
  const client = await pool.connect();

  let user;
  try {
    await client.query("BEGIN");
    const passwordHash = await bcrypt.hash(input.password, 12);
    const result = await client.query(
      `INSERT INTO users (name, email, password_hash, role, location)
       VALUES ($1, LOWER($2), $3, $4, $5)
       RETURNING id, name, email, role, location`,
      [input.name, input.email, passwordHash, input.role, input.location ?? null]
    );
    user = result.rows[0];

    if (input.role === "ngo") {
      await client.query(
        `INSERT INTO organizations (user_id, name, location)
         VALUES ($1, $2, $3)`,
        [user.id, input.organizationName, input.location ?? null]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  await establishSession(request, user.id);
  response.status(201).json({ user: publicUser(user) });
});

router.post("/login", async (request, response) => {
  const input = parseInput(loginSchema, request.body);
  const result = await pool.query(
    `SELECT id, name, email, password_hash, role, location, is_active
     FROM users
     WHERE email = LOWER($1)`,
    [input.email]
  );
  const user = result.rows[0];

  if (!user || !user.is_active || !(await bcrypt.compare(input.password, user.password_hash))) {
    throw new HttpError(401, "Email or password is incorrect");
  }

  await establishSession(request, user.id);
  response.json({ user: publicUser(user) });
});

router.get("/me", requireAuth, async (request, response) => {
  response.json({ user: publicUser(request.user) });
});

router.post("/logout", (request, response, next) => {
  if (!request.session) {
    response.sendStatus(204);
    return;
  }

  request.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }
    response.clearCookie("volunteerhub.sid");
    response.sendStatus(204);
  });
});

export default router;
