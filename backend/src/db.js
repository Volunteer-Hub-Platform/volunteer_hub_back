import pg from "pg";
import { config } from "./config.js";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.DB_SSL ? { rejectUnauthorized: true } : undefined
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});
