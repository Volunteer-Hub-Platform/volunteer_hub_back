import app from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";

try {
  await pool.query("SELECT 1");
  app.listen(config.PORT, () => {
    console.log(`Volunteer Hub API listening on http://localhost:${config.PORT}`);
  });
} catch (error) {
  console.error("Could not start the API. Check the PostgreSQL connection.", error);
  await pool.end();
  process.exit(1);
}
