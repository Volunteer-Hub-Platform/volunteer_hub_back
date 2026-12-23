import "dotenv/config";
import { z } from "zod";

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  FRONTEND_ORIGIN: z.string().url().default("http://127.0.0.1:5500"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DB_SSL: z.enum(["true", "false"]).default("false"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters")
});

const result = configSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment configuration:", result.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = {
  ...result.data,
  DB_SSL: result.data.DB_SSL === "true"
};
