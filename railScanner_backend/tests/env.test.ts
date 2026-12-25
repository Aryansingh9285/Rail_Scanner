import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { errorHandler } from "../src/common/errors/errorHandler.js";

let envSchema: (typeof import("../src/config/env.js"))["envSchema"];
let app: (typeof import("../src/app.js"))["app"];

const validEnv = {
  PORT: "4000",
  MONGODB_URI: "mongodb://localhost:27017/rail_scanner",
  WEB_ORIGIN: "https://railscanner.example",
};

// Set fake env values first, then load the app (it reads env on import).
beforeAll(async () => {
  vi.stubEnv("PORT", "3000");
  vi.stubEnv("MONGODB_URI", "mongodb://localhost:27017/rail_scanner");
  vi.stubEnv("WEB_ORIGIN", "http://localhost:5173");

  ({ envSchema } = await import("../src/config/env.js"));
  ({ app } = await import("../src/app.js"));
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("environment settings", () => {
  it("accepts valid values and turns PORT into a number", () => {
    const result = envSchema.safeParse(validEnv);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(4000);
    }
  });

  it("rejects a bad port, database URI and web origin", () => {
    const result = envSchema.safeParse({
      PORT: "70000",
      MONGODB_URI: "not-a-mongodb-uri",
      WEB_ORIGIN: "not-a-url",
    });

    expect(result.success).toBe(false);
  });
});

describe("health routes", () => {
  it("GET /health says the server is running", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("GET /api/v1/health reports the database is down and sends a request id", async () => {
    const response = await request(app)
      .get("/api/v1/health")
      .set("Origin", "http://localhost:5173");

    // No database is connected in tests, so "degraded" is expected.
    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "degraded",
      api: "ok",
      database: { status: "disconnected" },
    });
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(response.headers["x-request-id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
});

describe("security", () => {
  it("blocks websites that are not on the allowed list (CORS)", async () => {
    const response = await request(app)
      .get("/api/v1/health")
      .set("Origin", "https://not-allowed.example");

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects JSON bodies that are too big", async () => {
    const response = await request(app)
      .post("/api/v1/health")
      .send({ payload: "x".repeat(1024 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({ error: "Payload Too Large" });
  });

  it("hides internal error details from users", async () => {
    const errorApp = express();
    errorApp.get("/failure", (_req, _res, next) => {
      next(new Error("sensitive internal details"));
    });
    errorApp.use(errorHandler);

    const response = await request(errorApp).get("/failure");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal Server Error" });
    expect(response.text).not.toContain("sensitive internal details");
    expect(response.text).not.toContain("stack");
  });
});
