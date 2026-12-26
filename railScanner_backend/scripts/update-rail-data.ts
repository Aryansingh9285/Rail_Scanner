import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

type JsonRecord = Record<string, unknown>;

const dataDirectory = fileURLToPath(new URL("../data/", import.meta.url));
const datasetFiles = ["stations.json", "trains.json", "schedules.json"] as const;
const apiHeaders = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "RailScanner-data-refresh",
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, description: string): JsonRecord {
  if (!isRecord(value)) throw new Error(`Invalid ${description}: expected an object`);
  return value;
}

function requireString(value: unknown, description: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Invalid ${description}: expected a non-empty string`);
  }
  return value;
}

function validatePoint(geometry: unknown, description: string): void {
  if (geometry === null) return;
  const point = requireRecord(geometry, description);
  if (point.type !== "Point" || !Array.isArray(point.coordinates) || point.coordinates.length !== 2) {
    throw new Error(`Invalid ${description}: expected a GeoJSON Point or null`);
  }
  const [longitude, latitude] = point.coordinates;
  if (
    typeof longitude !== "number" ||
    typeof latitude !== "number" ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude) ||
    Math.abs(longitude) > 180 ||
    Math.abs(latitude) > 90
  ) {
    throw new Error(`Invalid ${description}: coordinates must be valid longitude/latitude values`);
  }
}

function validateLine(geometry: unknown, description: string): void {
  if (geometry === null) return;
  const line = requireRecord(geometry, description);
  if (line.type !== "LineString" || !Array.isArray(line.coordinates)) {
    throw new Error(`Invalid ${description}: expected a GeoJSON LineString or null`);
  }
  for (const coordinate of line.coordinates) {
    if (
      !Array.isArray(coordinate) ||
      coordinate.length !== 2 ||
      typeof coordinate[0] !== "number" ||
      typeof coordinate[1] !== "number" ||
      !Number.isFinite(coordinate[0]) ||
      !Number.isFinite(coordinate[1]) ||
      Math.abs(coordinate[0]) > 180 ||
      Math.abs(coordinate[1]) > 90
    ) {
      throw new Error(`Invalid ${description}: malformed coordinate`);
    }
  }
}

async function download(url: string, destination: string): Promise<void> {
  const response = await fetch(url, { headers: apiHeaders, signal: AbortSignal.timeout(120_000) });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status} ${response.statusText}): ${url}`);
  }
  await writeFile(destination, new Uint8Array(await response.arrayBuffer()));
}

async function validateStations(path: string): Promise<{ count: number; codes: Set<string> }> {
  const collection: unknown = JSON.parse(await readFile(path, "utf8"));
  const root = requireRecord(collection, "stations dataset");
  if (root.type !== "FeatureCollection" || !Array.isArray(root.features)) {
    throw new Error("Invalid stations dataset: expected a GeoJSON FeatureCollection");
  }

  const codes = new Set<string>();
  for (const [index, rawFeature] of root.features.entries()) {
    const feature = requireRecord(rawFeature, `station feature ${index}`);
    const properties = requireRecord(feature.properties, `station properties ${index}`);
    const code = requireString(properties.code, `station code ${index}`);
    if (typeof properties.name !== "string") {
      throw new Error(`Invalid station name for station ${code}`);
    }
    if (codes.has(code)) throw new Error(`Duplicate station code in upstream data: ${code}`);
    codes.add(code);
    validatePoint(feature.geometry, `station geometry ${code}`);
  }
  return { count: root.features.length, codes };
}

async function validateTrains(path: string): Promise<{ count: number; numbers: Set<string> }> {
  const collection: unknown = JSON.parse(await readFile(path, "utf8"));
  const root = requireRecord(collection, "trains dataset");
  if (root.type !== "FeatureCollection" || !Array.isArray(root.features)) {
    throw new Error("Invalid trains dataset: expected a GeoJSON FeatureCollection");
  }

  const numbers = new Set<string>();
  for (const [index, rawFeature] of root.features.entries()) {
    const feature = requireRecord(rawFeature, `train feature ${index}`);
    const properties = requireRecord(feature.properties, `train properties ${index}`);
    const number = requireString(properties.number, `train number ${index}`);
    requireString(properties.from_station_code, `train source ${number}`);
    requireString(properties.to_station_code, `train destination ${number}`);
    if (typeof properties.name !== "string") {
      throw new Error(`Invalid train name for train ${number}`);
    }
    if (numbers.has(number)) throw new Error(`Duplicate train number in upstream data: ${number}`);
    numbers.add(number);
    validateLine(feature.geometry, `train geometry ${number}`);
  }
  return { count: root.features.length, numbers };
}

async function validateSchedules(
  path: string,
  stationCodes: Set<string>,
  trainNumbers: Set<string>,
): Promise<number> {
  const schedules: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(schedules)) throw new Error("Invalid schedules dataset: expected an array");

  for (const [index, rawStop] of schedules.entries()) {
    const stop = requireRecord(rawStop, `schedule stop ${index}`);
    const trainNumber = requireString(stop.train_number, `schedule train number ${index}`);
    const stationCode = requireString(stop.station_code, `schedule station code ${index}`);
    if (!trainNumbers.has(trainNumber)) {
      throw new Error(`Schedule stop ${index} references unknown train ${trainNumber}`);
    }
    if (!stationCodes.has(stationCode)) {
      throw new Error(`Schedule stop ${index} references unknown station ${stationCode}`);
    }
    if (typeof stop.id !== "number" || !Number.isFinite(stop.id)) {
      throw new Error(`Invalid schedule stop id at index ${index}`);
    }
    if (stop.day !== null && (typeof stop.day !== "number" || !Number.isFinite(stop.day))) {
      throw new Error(`Invalid schedule day at index ${index}`);
    }
    requireString(stop.arrival, `schedule arrival ${index}`);
    requireString(stop.departure, `schedule departure ${index}`);
  }
  return schedules.length;
}

async function updateRailData(): Promise<void> {
  const commitResponse = await fetch(
    "https://api.github.com/repos/datameet/railways/commits/master",
    { headers: apiHeaders, signal: AbortSignal.timeout(30_000) },
  );
  if (!commitResponse.ok) {
    throw new Error(
      `Could not resolve DataMeet's master commit (${commitResponse.status} ${commitResponse.statusText})`,
    );
  }
  const commit = requireRecord(await commitResponse.json(), "GitHub commit response");
  const sha = requireString(commit.sha, "GitHub commit SHA");
  const commitInfo = requireRecord(commit.commit, "GitHub commit metadata");
  const committer = requireRecord(commitInfo.committer, "GitHub committer metadata");
  const committedAt = requireString(committer.date, "GitHub commit date");
  const stagingDirectory = await mkdtemp(join(dataDirectory, ".railways-refresh-"));
  const manifestName = "railways-source.json";
  const filesToReplace = [...datasetFiles, manifestName, "train-source.json"];

  try {
    for (const file of datasetFiles) {
      const url = `https://raw.githubusercontent.com/datameet/railways/${sha}/${file}`;
      await download(url, join(stagingDirectory, file));
    }

    const stationData = await validateStations(join(stagingDirectory, "stations.json"));
    const trainData = await validateTrains(join(stagingDirectory, "trains.json"));
    const scheduleCount = await validateSchedules(
      join(stagingDirectory, "schedules.json"),
      stationData.codes,
      trainData.numbers,
    );
    const manifest = {
      repository: "datameet/railways",
      commit: sha,
      committedAt,
      license: "CC0-1.0",
      refreshedAt: new Date().toISOString(),
      counts: {
        stations: stationData.count,
        trains: trainData.count,
        schedules: scheduleCount,
      },
    };
    const trainManifest = {
      repository: "datameet/railways",
      commit: sha,
      committedAt,
      license: "CC0-1.0",
      refreshedAt: manifest.refreshedAt,
      counts: {
        trains: trainData.count,
        schedules: scheduleCount,
      },
      quality: {
        sourceFreshness: "Source dataset is historical; no per-train effective date is published.",
      },
    };
    await writeFile(
      join(stagingDirectory, manifestName),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    await writeFile(
      join(stagingDirectory, "train-source.json"),
      `${JSON.stringify(trainManifest, null, 2)}\n`,
      "utf8",
    );

    const backedUp: string[] = [];
    const installed: string[] = [];
    try {
      for (const file of filesToReplace) {
        const currentFile = join(dataDirectory, file);
        try {
          await rename(currentFile, join(stagingDirectory, `${file}.backup`));
          backedUp.push(file);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
      }

      for (const file of filesToReplace) {
        await rename(join(stagingDirectory, file), join(dataDirectory, file));
        installed.push(file);
      }
    } catch (error) {
      for (const file of installed) {
        await rm(join(dataDirectory, file), { force: true });
      }
      for (const file of backedUp) {
        await rename(join(stagingDirectory, `${file}.backup`), join(dataDirectory, file));
      }
      throw error;
    }

    console.info(
      `Updated DataMeet ${sha.slice(0, 7)} (${committedAt}): ${stationData.count} stations, ${trainData.count} trains, ${scheduleCount} stops.`,
    );
  } finally {
    await rm(stagingDirectory, { recursive: true, force: true });
  }
}

updateRailData().catch((error: unknown) => {
  console.error("Rail data refresh failed:", error);
  process.exitCode = 1;
});
