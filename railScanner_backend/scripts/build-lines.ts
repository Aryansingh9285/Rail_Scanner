import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { simplifyLine, type Coordinate } from "../src/common/utils/geo.js";

type TrainFeature = {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: Coordinate[] } | null;
  properties: {
    number: string;
    name: string;
    type?: string | null;
    from_station_code?: string;
    to_station_code?: string;
  };
};
type LineFeature = {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: Coordinate[] };
  properties: {
    trainNumber: string;
    name: string;
    type: string | null;
    from: string | null;
    to: string | null;
  };
};
type TrainCollection = { type: "FeatureCollection"; features: TrainFeature[] };

const sourceFile = fileURLToPath(new URL("../data/trains.json", import.meta.url));
const outputFile = fileURLToPath(new URL("../data/lines.geojson", import.meta.url));

async function buildLines(): Promise<void> {
  const source = JSON.parse(await readFile(sourceFile, "utf8")) as TrainCollection;
  const features: LineFeature[] = source.features.flatMap(({ geometry, properties }) => {
    if (
      geometry?.type !== "LineString" ||
      geometry.coordinates.length < 2 ||
      geometry.coordinates.some(
        (coordinate) =>
          coordinate.length !== 2 ||
          !Number.isFinite(coordinate[0]) ||
          !Number.isFinite(coordinate[1]),
      )
    ) {
      return [];
    }

    return [
      {
        type: "Feature",
        geometry: { type: "LineString", coordinates: simplifyLine(geometry.coordinates) },
        properties: {
          trainNumber: properties.number,
          name: properties.name,
          type: properties.type ?? null,
          from: properties.from_station_code ?? null,
          to: properties.to_station_code ?? null,
        },
      },
    ];
  });

  await writeFile(
    outputFile,
    `${JSON.stringify({ type: "FeatureCollection", features })}\n`,
    "utf8",
  );
  const coordinatesBefore = source.features.reduce(
    (total, feature) => total + (feature.geometry?.coordinates.length ?? 0),
    0,
  );
  const coordinatesAfter = features.reduce(
    (total, feature) => total + feature.geometry.coordinates.length,
    0,
  );
  console.info(
    `Built ${features.length} train lines; simplified ${coordinatesBefore} vertices to ${coordinatesAfter}.`,
  );
}

buildLines().catch((error: unknown) => {
  console.error("Line generation failed:", error);
  process.exitCode = 1;
});