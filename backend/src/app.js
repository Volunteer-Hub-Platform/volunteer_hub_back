import cors from "cors";
import express from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { pool } from "./db.js";
import { errorHandler, HttpError } from "./errors.js";
import adminRouter from "./routes/admin.js";
import activitiesRouter from "./routes/activities.js";
import applicationsRouter from "./routes/applications.js";
import authRouter from "./routes/auth.js";
import contactRouter from "./routes/contact.js";
import organizationsRouter from "./routes/organizations.js";
import profileRouter from "./routes/profile.js";

const app = express();
const PgSessionStore = connectPgSimple(session);

if (config.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(helmet());
app.use(cors({
  origin: config.FRONTEND_ORIGIN,
  credentials: true
}));
app.use(express.json({ limit: "100kb" }));
app.use(session({
  name: "volunteerhub.sid",
  store: new PgSessionStore({
    pool,
    tableName: "user_sessions",
    createTableIfMissing: true
  }),
  secret: config.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
}));

app.get("/api/health", async (request, response) => {
  await pool.query("SELECT 1");
  response.json({ status: "ok", database: "connected" });
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false
});
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});

app.use("/api/auth/register", authLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth", authRouter);
app.use("/api/activities", activitiesRouter);
app.use("/api", applicationsRouter);
app.use("/api/profile", profileRouter);
app.use("/api/contact", contactLimiter, contactRouter);
app.use("/api/organizations", organizationsRouter);
app.use("/api/admin", adminRouter);

app.use((request, response, next) => {
  next(new HttpError(404, "Route not found"));
});

app.use(errorHandler);

export default app;
