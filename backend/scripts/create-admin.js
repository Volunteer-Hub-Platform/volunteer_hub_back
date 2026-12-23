import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../src/db.js";

const input = z.object({
  ADMIN_EMAIL: z.string().trim().email().max(254),
  ADMIN_PASSWORD: z.string().min(8).max(72),
  ADMIN_NAME: z.string().trim().min(2).max(120).default("Volunteer Hub Admin")
}).safeParse(process.env);

try {
  if (!input.success) {
    console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (8-72 characters) in this terminal first.");
    process.exitCode = 1;
  } else {
    const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = input.data;
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, LOWER($2), $3, 'admin')`,
      [ADMIN_NAME, ADMIN_EMAIL, passwordHash]
    );
    console.log(`Admin account created for ${ADMIN_EMAIL}.`);
  }
} catch (error) {
  console.error("Could not create admin account:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
