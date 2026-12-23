import { pool } from "../db.js";
import { HttpError } from "../errors.js";

export const requireAuth = async (request, response, next) => {
  if (!request.session?.userId) {
    throw new HttpError(401, "Please sign in");
  }

  const result = await pool.query(
    `SELECT id, name, email, role, location, is_active
     FROM users
     WHERE id = $1`,
    [request.session.userId]
  );

  if (!result.rowCount || !result.rows[0].is_active) {
    throw new HttpError(401, "Please sign in");
  }

  request.user = result.rows[0];
  next();
};

export const requireRole = (...roles) => (request, response, next) => {
  if (!request.user || !roles.includes(request.user.role)) {
    next(new HttpError(403, "You do not have permission to perform this action"));
    return;
  }
  next();
};

export const establishSession = (request, userId) => new Promise((resolve, reject) => {
  request.session.regenerate((regenerateError) => {
    if (regenerateError) {
      reject(regenerateError);
      return;
    }

    request.session.userId = userId;
    request.session.save((saveError) => {
      if (saveError) reject(saveError);
      else resolve();
    });
  });
});
