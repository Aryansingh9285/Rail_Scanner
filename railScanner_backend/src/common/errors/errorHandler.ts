import type { ErrorRequestHandler } from "express";
import { logger } from "../../config/logger.js";

const messages: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  413: "Payload Too Large",
  429: "Too Many Requests",
  503: "Service Unavailable",
};


function getStatusCode(error: unknown): number {
  if (typeof error !== "object" || error === null) return 500;

  const status =
    ("status" in error && error.status) || ("statusCode" in error && error.statusCode);

  const isValid = typeof status === "number" && status >= 400 && status < 600;
  return isValid ? status : 500;
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const statusCode = getStatusCode(error);


  logger.error({ err: error, statusCode }, "HTTP request failed");

  const fallback = statusCode >= 500 ? "Internal Server Error" : "Request Failed";
  res.status(statusCode).json({ error: messages[statusCode] ?? fallback });
};
