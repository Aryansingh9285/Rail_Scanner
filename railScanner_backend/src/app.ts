import compression from "compression";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import mongoose from "mongoose";
import { pinoHttp } from "pino-http";
import { errorHandler } from "./common/errors/errorHandler.js";
import { notFound } from "./common/middleware/notFound.js";
import { requestId } from "./common/middleware/requestId.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { mapRouter } from "./modules/map/map.routes.js";

export const app = express();

const allowedOrigin = new URL(env.WEB_ORIGIN).origin;

// Readable names for mongoose connection states.
const databaseStates: Record<number, string> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

app.use(helmet()); // safe security headers
app.use(requestId); // gives each request a unique id

app.use(
  pinoHttp({
    logger,
    genReqId: (_req, res) => String(res.getHeader("X-Request-Id")),
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    customSuccessMessage: (req, res) => `${req.method} ${req.url} -> ${res.statusCode}`,
    customErrorMessage: (req, res) => `${req.method} ${req.url} -> ${res.statusCode}`,
    customProps: (req, res) => ({
      ip: req.socket.remoteAddress,
      userAgent: req.headers["user-agent"],
      origin: req.headers.origin,
      responseSize: res.getHeader("content-length"),
    }),
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
  }),
);

app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, origin === undefined || origin === allowedOrigin);
    },
  }),
);

app.use(compression()); 
app.use(express.json({ limit: "1mb" })); 

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000, 
    limit: 100,
  }),
);

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/api/v1/health", (_req, res) => {
  const database = databaseStates[mongoose.connection.readyState] ?? "unknown";
  const isHealthy = database === "connected";

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "degraded",
    api: "ok",
    database: { status: database },
  });
});
app.use("/api/v1/map", mapRouter);
app.use(notFound); 
app.use(errorHandler);
