import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

type JsonRecord = Record<string, unknown>;
type Coordinate = [number, number];
type GeoJsonGeometry = { type: "LineString"; coordinates: Coordinate[] } | null;
type TrainFeature = {
  type: "Feature";
  geometry: GeoJsonGeometry;
  properties: Record<string, unknown>;
};
type TrainCollection = { type: "FeatureCollection"; features: TrainFeature[] };
type RouteStop = {
  sequence: number;
  stationCode: string;
  stationName: string;
  arrivalTime: string | null;
  departureTime: string | null;
  journeyDay: number;
  distance: number;
};
type CandidateTrain = {
  trainNumber: string;
  trainName: string;
  type: string;
  source: { code: string; name: string };
  destination: { code: string; name: string };
  runningDays: Record<string, boolean>;
  overallDistanceKm: number;
  completeOrderedRoute: RouteStop[];
};
type TrainSchedule = {
  id: number;
  train_number: string;
  train_name: string;
  station_code: string;
  station_name: string;
  day: number;
  arrival: string | null;
  departure: string | null;
};

const dataDirectory = fileURLToPath(new URL("../data/", import.meta.url));
const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "RailScanner-train-data-refresh",
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown, description: string): JsonRecord {
  if (!isRecord(value)) throw new Error(`Invalid ${description}: expected an object`);
  return value;
}

function asNonEmptyString(value: unknown, description: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Invalid ${description}: expected a non-empty string`);
  }
  return value.trim();
}

function asNullableTime(value: unknown, description: string): string | null {
  if (value === null) return null;
  return asNonEmptyString(value, description);
}

async function download(url: string, destination: string): Promise<void> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status} ${response.statusText}): ${url}`);
  }
  await writeFile(destination, new Uint8Array(await response.arrayBuffer()));
}

function validateCandidate(
  input: unknown,
  stationNames: Map<string, string>,
  existingGeometries: Map<string, GeoJsonGeometry>,
): {
  trains: TrainCollection;
  schedules: TrainSchedule[];
  quality: {
    trainsWithRouteEndpointMismatch: number;
    routesWithZeroDistanceAtEveryStop: number;
    stopsWithNoArrivalOrDeparture: number;
  };
} {
  if (!Array.isArray(input)) throw new Error("Candidate train dataset must be a JSON array");

  const seenNumbers = new Set<string>();
  const features: TrainFeature[] = [];
  const schedules: TrainSchedule[] = [];
  let trainsWithRouteEndpointMismatch = 0;
  let routesWithZeroDistanceAtEveryStop = 0;
  let stopsWithNoArrivalOrDeparture = 0;
  let scheduleId = 0;

  for (const [index, rawTrain] of input.entries()) {
    const train = asRecord(rawTrain, `train ${index}`);
    const number = asNonEmptyString(train.trainNumber, `train number at index ${index}`);
    const type = asNonEmptyString(train.type, `train type for ${number}`);
    const source = asRecord(train.source, `source for train ${number}`);
    const destination = asRecord(train.destination, `destination for train ${number}`);
    const sourceCode = asNonEmptyString(source.code, `source code for train ${number}`);
    const sourceName = asNonEmptyString(source.name, `source name for train ${number}`);
    const destinationCode = asNonEmptyString(destination.code, `destination code for train ${number}`);
    const destinationName = asNonEmptyString(destination.name, `destination name for train ${number}`);
    const name =
      typeof train.trainName === "string" && train.trainName.trim() !== ""
        ? train.trainName.trim()
        : `${sourceName} - ${destinationName} (${number})`;
    if (!stationNames.has(sourceCode) || !stationNames.has(destinationCode)) {
      throw new Error(`Unknown source or destination station for train ${number}`);
    }
    const runningDays = asRecord(train.runningDays, `running days for train ${number}`);
    if (Object.values(runningDays).some((day) => typeof day !== "boolean")) {
      throw new Error(`Invalid running-day flags for train ${number}`);
    }
    if (typeof train.overallDistanceKm !== "number" || !Number.isFinite(train.overallDistanceKm)) {
      throw new Error(`Invalid distance for train ${number}`);
    }
    if (!Array.isArray(train.completeOrderedRoute) || train.completeOrderedRoute.length === 0) {
      throw new Error(`Train ${number} has no route stops`);
    }
    if (seenNumbers.has(number)) throw new Error(`Duplicate train number in candidate: ${number}`);
    seenNumbers.add(number);

    const route = train.completeOrderedRoute.map((rawStop, stopIndex): RouteStop => {
      const stop = asRecord(rawStop, `stop ${stopIndex} for train ${number}`);
      const stationCode = asNonEmptyString(stop.stationCode, `station code for train ${number}`);
      const sourceStationName = stationNames.get(stationCode);
      if (!sourceStationName) {
        throw new Error(`Unknown station ${stationCode} in route for train ${number}`);
      }
      const stationName =
        typeof stop.stationName === "string" && stop.stationName.trim() !== ""
          ? stop.stationName.trim()
          : sourceStationName;
      if (stop.sequence !== stopIndex + 1 || typeof stop.journeyDay !== "number") {
        throw new Error(`Invalid route ordering or journey day for train ${number}`);
      }
      if (typeof stop.distance !== "number" || !Number.isFinite(stop.distance)) {
        throw new Error(`Invalid route distance for train ${number}`);
      }
      const arrivalTime = asNullableTime(stop.arrivalTime, `arrival time for train ${number}`);
      const departureTime = asNullableTime(stop.departureTime, `departure time for train ${number}`);
      if (arrivalTime === null && departureTime === null) stopsWithNoArrivalOrDeparture += 1;
      schedules.push({
        id: scheduleId,
        train_number: number,
        train_name: name,
        station_code: stationCode,
        station_name: stationName,
        day: stop.journeyDay,
        arrival: arrivalTime,
        departure: departureTime,
      });
      scheduleId += 1;

      return {
        sequence: stop.sequence,
        stationCode,
        stationName,
        arrivalTime,
        departureTime,
        journeyDay: stop.journeyDay,
        distance: stop.distance,
      };
    });

    if (route[0]?.stationCode !== sourceCode || route.at(-1)?.stationCode !== destinationCode) {
      trainsWithRouteEndpointMismatch += 1;
    }
    if (route.every((stop) => stop.distance === 0)) routesWithZeroDistanceAtEveryStop += 1;

    features.push({
      type: "Feature",
      geometry: existingGeometries.get(number) ?? null,
      properties: {
        number,
        name,
        type,
        from_station_code: sourceCode,
        from_station_name: sourceName,
        to_station_code: destinationCode,
        to_station_name: destinationName,
        departure: route[0]?.departureTime ?? null,
        arrival: route.at(-1)?.arrivalTime ?? null,
        distance: train.overallDistanceKm,
        running_days: runningDays,
      },
    });
  }

  return {
    trains: { type: "FeatureCollection", features },
    schedules,
    quality: {
      trainsWithRouteEndpointMismatch,
      routesWithZeroDistanceAtEveryStop,
      stopsWithNoArrivalOrDeparture,
    },
  };
}

async function updateTrainData(): Promise<void> {
  const commitResponse = await fetch(
    "https://api.github.com/repos/prasenjit-27/Indian-Railway-Data/commits/main",
    { headers, signal: AbortSignal.timeout(30_000) },
  );
  if (!commitResponse.ok) {
    throw new Error(
      `Could not resolve train-data repository commit (${commitResponse.status} ${commitResponse.statusText})`,
    );
  }
  const commit = asRecord(await commitResponse.json(), "GitHub commit response");
  const sha = asNonEmptyString(commit.sha, "GitHub commit SHA");
  const commitInfo = asRecord(commit.commit, "GitHub commit metadata");
  const author = asRecord(commitInfo.author, "GitHub author metadata");
  const committedAt = asNonEmptyString(author.date, "GitHub commit date");
  const stagingDirectory = await mkdtemp(join(dataDirectory, ".train-data-refresh-"));
  const trainsPath = join(dataDirectory, "trains.json");
  const schedulesPath = join(dataDirectory, "schedules.json");
  const manifestPath = join(dataDirectory, "train-source.json");
  const stagedNames = ["trains.json", "schedules.json", "train-source.json"] as const;

  try {
    const candidatePath = join(stagingDirectory, "candidate-trains.json");
    const candidateUrl = `https://raw.githubusercontent.com/prasenjit-27/Indian-Railway-Data/${sha}/trains.json`;
    await download(candidateUrl, candidatePath);

    const [candidateText, stationText, existingTrainText] = await Promise.all([
      readFile(candidatePath, "utf8"),
      readFile(join(dataDirectory, "stations.json"), "utf8"),
      readFile(trainsPath, "utf8"),
    ]);
    const stationCollection = asRecord(JSON.parse(stationText), "stations dataset");
    const stationNames = new Map<string, string>();
    if (!Array.isArray(stationCollection.features)) {
      throw new Error("Stations dataset has no GeoJSON features");
    }
    for (const feature of stationCollection.features) {
      const properties = asRecord(asRecord(feature, "station feature").properties, "station properties");
      const code = asNonEmptyString(properties.code, "station code");
      stationNames.set(
        code,
        typeof properties.name === "string" && properties.name.trim() !== ""
          ? properties.name.trim()
          : code,
      );
    }

    const existingTrainCollection = JSON.parse(existingTrainText) as TrainCollection;
    const existingGeometries = new Map(
      existingTrainCollection.features.map((feature) => [
        String(feature.properties.number),
        feature.geometry,
      ]),
    );
    const converted = validateCandidate(
      JSON.parse(candidateText),
      stationNames,
      existingGeometries,
    );
    const manifest = {
      repository: "prasenjit-27/Indian-Railway-Data",
      commit: sha,
      committedAt,
      license: "MIT",
      refreshedAt: new Date().toISOString(),
      counts: {
        trains: converted.trains.features.length,
        schedules: converted.schedules.length,
        preservedDataMeetLineGeometries: converted.trains.features.filter(
          (feature) => feature.geometry !== null,
        ).length,
      },
      quality: {
        ...converted.quality,
        sourceFreshness: "Unverified; repository commit date is not a timetable effective date.",
        preservedLineGeometryFreshness:
          "Line geometries retained from the existing DataMeet-derived train file.",
      },
    };

    await Promise.all([
      writeFile(join(stagingDirectory, "trains.json"), `${JSON.stringify(converted.trains)}\n`),
      writeFile(join(stagingDirectory, "schedules.json"), `${JSON.stringify(converted.schedules)}\n`),
      writeFile(join(stagingDirectory, "train-source.json"), `${JSON.stringify(manifest, null, 2)}\n`),
    ]);

    const currentPaths = [trainsPath, schedulesPath, manifestPath];
    const backedUp: string[] = [];
    const installed: string[] = [];
    try {
      for (const [index, currentPath] of currentPaths.entries()) {
        const name = stagedNames[index]!;
        try {
          await rename(currentPath, join(stagingDirectory, `${name}.backup`));
          backedUp.push(name);
        } catch (error) {
          if (!isRecord(error) || error.code !== "ENOENT") throw error;
        }
      }
      for (const name of stagedNames) {
        await rename(join(stagingDirectory, name), join(dataDirectory, name));
        installed.push(name);
      }
    } catch (error) {
      for (const name of installed) await rm(join(dataDirectory, name), { force: true });
      for (const name of backedUp) {
        await rename(join(stagingDirectory, `${name}.backup`), join(dataDirectory, name));
      }
      throw error;
    }

    console.info(
      `Imported ${converted.trains.features.length} trains and ${converted.schedules.length} stops from ${sha.slice(0, 7)}. Quality warnings are recorded in train-source.json.`,
    );
  } finally {
    await rm(stagingDirectory, { recursive: true, force: true });
  }
}

updateTrainData().catch((error: unknown) => {
  console.error("Train data update failed:", error);
  process.exitCode = 1;
});
