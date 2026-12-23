import { Router } from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { parseInput } from "../errors.js";

const router = Router();

const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(10000)
});

router.post("/", async (request, response) => {
  const input = parseInput(contactSchema, request.body);
  const result = await pool.query(
    `INSERT INTO contact_messages (full_name, email, subject, message)
     VALUES ($1, LOWER($2), $3, $4)
     RETURNING id, created_at AS "createdAt"`,
    [input.fullName, input.email, input.subject, input.message]
  );
  response.status(201).json({ message: "Message received", contactMessage: result.rows[0] });
});

export default router;
