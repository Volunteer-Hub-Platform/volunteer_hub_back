export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const parseInput = (schema, input) => {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new HttpError(400, "Invalid request data", result.error.flatten());
  }
  return result.data;
};

export const parseId = (value) => {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new HttpError(400, "ID must be a positive integer");
  }
  return value;
};

export const errorHandler = (error, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error.code === "23505") {
    response.status(409).json({ error: "A record with that value already exists" });
    return;
  }

  if (error.code === "23503") {
    response.status(409).json({ error: "This operation conflicts with related records" });
    return;
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) {
    console.error(error);
  }

  response.status(status).json({
    error: status === 500 ? "Internal server error" : error.message,
    ...(error.details ? { details: error.details } : {})
  });
};
