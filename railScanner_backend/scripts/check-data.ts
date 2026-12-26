import mongoose from "mongoose";
import { connectDatabase } from "../src/config/db.js";
import { Station } from "../src/modules/stations/stations.model.js";
import { TimetableStop } from "../src/modules/timetable/timetable.model.js";
import { Train } from "../src/modules/trains/trains.model.js";

async function checkData(): Promise<void> {
  const [stationsWithoutCoordinates, trainsWithWrongFirstStop, duplicateStops] =
    await Promise.all([
      Station.find({ location: null })
        .select({ _id: 0, code: 1, name: 1 })
        .lean(),
      TimetableStop.aggregate([
        { $sort: { trainNumber: 1, sequence: 1 } },
        {
          $group: {
            _id: "$trainNumber",
            firstStationCode: { $first: "$stationCode" },
          },
        },
        {
          $lookup: {
            from: Train.collection.name,
            localField: "_id",
            foreignField: "number",
            as: "train",
          },
        },
        { $unwind: "$train" },
        { $match: { $expr: { $ne: ["$firstStationCode", "$train.from"] } } },
        {
          $project: {
            _id: 0,
            trainNumber: "$_id",
            firstStationCode: 1,
            source: "$train.from",
          },
        },
      ]),
      TimetableStop.aggregate([
        {
          $group: {
            _id: {
              trainNumber: "$trainNumber",
              stationCode: "$stationCode",
              dayOffset: "$dayOffset",
              arrival: "$arrival",
              departure: "$departure",
            },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 1 } } },
        {
          $facet: {
            summary: [{ $count: "count" }],
            examples: [{ $limit: 100 }],
          },
        },
      ]),
    ]);

  console.info(
    JSON.stringify(
      {
        stationsWithoutCoordinates: {
          count: stationsWithoutCoordinates.length,
          examples: stationsWithoutCoordinates.slice(0, 100),
        },
        trainsWithWrongFirstStop: {
          count: trainsWithWrongFirstStop.length,
          examples: trainsWithWrongFirstStop.slice(0, 100),
        },
        duplicateStops: {
          count: duplicateStops[0]?.summary[0]?.count ?? 0,
          examples: duplicateStops[0]?.examples ?? [],
        },
      },
      null,
      2,
    ),
  );
}

connectDatabase()
  .then(checkData)
  .catch((error: unknown) => {
    console.error("Data checks failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });