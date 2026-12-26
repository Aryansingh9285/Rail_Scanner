import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../src/modules/map/map.service.js", () => {
  const cachedGeoJson = {
    body: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "LineString", coordinates: [[75, 20], [76, 21]] },
          properties: { trainNumber: "12345" },
        },
      ],
    },
    etag: '"test-lines-etag"',
  };
  return {
    getLineFeatures: vi.fn(async () => cachedGeoJson),
    getStationFeatures: vi.fn(async () => cachedGeoJson),
  };
});

let app: (typeof import("../src/app.js"))["app"];

beforeAll(async () => {
  vi.stubEnv("PORT", "3000");
  vi.stubEnv("MONGODB_URI", "mongodb://localhost:27017/rail_scanner");
  vi.stubEnv("WEB_ORIGIN", "http://localhost:5173");
  ({ app } = await import("../src/app.js"));
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe("map line endpoint", () => {
  it("returns cached GeoJSON with an ETag and supports conditional requests", async () => {
    const first = await request(app).get("/api/v1/map/lines");

    expect(first.status).toBe(200);
    expect(first.body.type).toBe("FeatureCollection");
    expect(first.body.features).toHaveLength(1);
    expect(first.headers.etag).toBe('"test-lines-etag"');

    const unchanged = await request(app)
      .get("/api/v1/map/lines")
      .set("If-None-Match", first.headers.etag);
    expect(unchanged.status).toBe(304);
    expect(unchanged.headers.etag).toBe(first.headers.etag);
  });
});
