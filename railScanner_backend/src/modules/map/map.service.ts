import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import NodeCache from "node-cache";
import { Station } from "../stations/stations.model.js";

type GeoJsonFeature = {
  type: "Feature";
  geometry:
    | { type: "Point"; coordinates: [number, number] }
    | { type: "LineString"; coordinates: number[][] }
    | null;
  properties: Record<string, unknown>;
};
type GeoJsonCollection = { type: "FeatureCollection"; features: GeoJsonFeature[] };
type CachedGeoJson = { body: GeoJsonCollection; etag: string };

const cache = new NodeCache({ stdTTL: 3600, checkperiod: 600 });
const linesFile = fileURLToPath(new URL("../../../data/lines.geojson", import.meta.url));

function cacheGeoJson(key: string, body: GeoJsonCollection): CachedGeoJson {
  const cached: CachedGeoJson = {
    body,
    etag: `"${createHash("sha256").update(JSON.stringify(body)).digest("hex")}"`,
  };
  cache.set(key, cached);
  return cached;
}

export async function getStationFeatures(): Promise<CachedGeoJson> {
  const cached = cache.get<CachedGeoJson>("stations");
  if (cached) return cached;

  const stations = await Station.find()
    .select({ code: 1, name: 1, state: 1, zone: 1, location: 1 })
    .lean();

  const features: GeoJsonFeature[] = stations.map((station) => {
    const coordinates = station.location?.coordinates;
    const [longitude, latitude] = coordinates ?? [];
    const pointCoordinates: [number, number] | null =
      coordinates?.length === 2 && longitude !== undefined && latitude !== undefined
        ? [longitude, latitude]
        : null;
    const geometry = pointCoordinates ? { type: "Point" as const, coordinates: pointCoordinates } : null;
    return {
      type: "Feature",
      geometry,
      properties: {
        code: station.code,
        name: station.name,
        state: station.state,
        zone: station.zone,
      },
    };
  });
  return cacheGeoJson("stations", { type: "FeatureCollection", features });
}

export async function getLineFeatures(): Promise<CachedGeoJson> {
  const cached = cache.get<CachedGeoJson>("lines");
  if (cached) return cached;

  const content = await readFile(linesFile, "utf8");
  const body = JSON.parse(content) as GeoJsonCollection;
  return cacheGeoJson("lines", body);
}