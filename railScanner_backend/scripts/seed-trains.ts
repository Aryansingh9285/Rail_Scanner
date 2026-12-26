import mongoose from "mongoose";
import type { Types } from "mongoose";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { connectDatabase } from "../src/config/db.js";
import { Station } from "../src/modules/stations/stations.model.js";
import { TimetableStop } from "../src/modules/timetable/timetable.model.js";
import { Train } from "../src/modules/trains/trains.model.js";

type TrainFeature = {
  properties: {
    number: string;
    name: string;
    type: string | null;
    from_station_code: string;
    to_station_code: string;
  };
};
type TrainCollection = { type: "FeatureCollection"; features: TrainFeature[] };
type Schedule = {
  id: number;
  train_number: string;
  station_code: string;
  day: number | null;
  arrival: string | null;
  departure: string | null;
};

const trainsFile = fileURLToPath(new URL("../data/trains.json", import.meta.url));
const schedulesFile = fileURLToPath(new URL("../data/schedules.json", import.meta.url));

function timeOrNull(value: string | null): string | null {
  return value && value !== "None" ? value : null;
}

async function seedTrains(): Promise<void> {
  const [trainSource, schedules] = await Promise.all([
    readFile(trainsFile, "utf8").then((value) => JSON.parse(value) as TrainCollection),
    readFile(schedulesFile, "utf8").then((value) => JSON.parse(value) as Schedule[]),
  ]);
  const trainNumbers = new Set<string>();
  const schedulesByTrain = new Map<string, Schedule[]>();

  for (const schedule of schedules) {
    const trainStops = schedulesByTrain.get(schedule.train_number) ?? [];
    trainStops.push(schedule);
    schedulesByTrain.set(schedule.train_number, trainStops);
  }

  const trainOperations = trainSource.features.map(({ properties }) => {
    const number = properties.number?.trim();
    const from = properties.from_station_code?.trim();
    const to = properties.to_station_code?.trim();
    if (!number || !from || !to || trainNumbers.has(number)) {
      throw new Error(`Invalid or duplicate train record: ${properties.number}`);
    }
    trainNumbers.add(number);
    return {
      updateOne: {
        filter: { number },
        update: {
          $set: {
            number,
            name: properties.name?.trim() || `${from} - ${to} (${number})`,
            type: properties.type,
            from,
            to,
          },
        },
        upsert: true,
      },
    };
  });

  await Promise.all([Train.init(), Station.init(), TimetableStop.init()]);
  for (let offset = 0; offset < trainOperations.length; offset += 1000) {
    await Train.bulkWrite(trainOperations.slice(offset, offset + 1000), { ordered: false });
  }

  const [trainRecords, stationRecords] = await Promise.all([
    Train.find().select({ _id: 1, number: 1 }).lean(),
    Station.find().select({ _id: 1, code: 1 }).lean(),
  ]);
  const trainIds = new Map(trainRecords.map((train) => [train.number, train._id]));
  const stationIds = new Map(stationRecords.map((station) => [station.code, station._id]));
  const stopOperations: Array<{
    updateOne: {
      filter: { trainNumber: string; sequence: number };
      update: {
        $set: {
          train: Types.ObjectId;
          trainNumber: string;
          sequence: number;
          station: Types.ObjectId;
          stationCode: string;
          dayOffset: number;
          arrival: string | null;
          departure: string | null;
        };
      };
      upsert: true;
    };
  }> = [];
  let stopCount = 0;
  const flushStopOperations = async (): Promise<void> => {
    if (stopOperations.length === 0) return;
    const operations = stopOperations.splice(0, 1000);
    await TimetableStop.bulkWrite(operations, { ordered: false });
  };
  const cleanupOperations: Array<{
    deleteMany: { filter: { trainNumber: string; sequence: { $gte: number } } };
  }> = [];

  for (const [trainNumber, trainId] of trainIds) {
    const stops = schedulesByTrain.get(trainNumber);
    if (!stops) throw new Error(`No schedule entries for train ${trainNumber}`);
    stops.sort((left, right) => left.id - right.id);

    for (let sequence = 0; sequence < stops.length; sequence += 1) {
      const stop = stops[sequence]!;
      const stationId = stationIds.get(stop.station_code);
      if (!stationId) {
        throw new Error(`Unknown station ${stop.station_code} in train ${trainNumber}`);
      }

      stopOperations.push({
        updateOne: {
          filter: { trainNumber, sequence },
          update: {
            $set: {
              train: trainId,
              trainNumber,
              sequence,
              station: stationId,
              stationCode: stop.station_code,
              dayOffset: typeof stop.day === "number" ? Math.max(0, stop.day - 1) : 0,
              arrival: timeOrNull(stop.arrival),
              departure: timeOrNull(stop.departure),
            },
          },
          upsert: true,
        },
      });
      stopCount += 1;
      if (stopOperations.length === 1000) await flushStopOperations();
    }

    cleanupOperations.push({
      deleteMany: {
        filter: { trainNumber, sequence: { $gte: stops.length } },
      },
    });
  }

  await flushStopOperations();
  for (let offset = 0; offset < cleanupOperations.length; offset += 1000) {
    await TimetableStop.bulkWrite(cleanupOperations.slice(offset, offset + 1000), {
      ordered: false,
    });
  }
  await TimetableStop.deleteMany({ trainNumber: { $nin: [...trainNumbers] } });

  const [trainDocumentCount, stopDocumentCount] = await Promise.all([
    Train.countDocuments(),
    TimetableStop.countDocuments(),
  ]);
  console.info(
    `Train seed complete: ${trainDocumentCount} train documents and ${stopDocumentCount} timetable stops (${trainNumbers.size} source trains, ${stopCount} source stops).`,
  );
}

connectDatabase()
  .then(seedTrains)
  .catch((error: unknown) => {
    console.error("Train seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });