import mongoose from "mongoose";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { connectDatabase } from "../src/config/db.js";
import { Station } from "../src/modules/stations/stations.model.js";

type StationFeature = {
  geometry: { type: "Point"; coordinates: [number, number] } | null;
  properties: { code: string; name: string; state: string | null; zone: string | null };
};

type StationCollection = { type: "FeatureCollection"; features: StationFeature[] };
const stationsFile = fileURLToPath(new URL("../data/stations.json", import.meta.url));

async function seedStations(): Promise<void> {
  const source = JSON.parse(await readFile(stationsFile, "utf8")) as StationCollection;
  const codes = new Set<string>();
  const operations = source.features.map(({ geometry, properties }) => {
    const code = properties.code?.trim();
    if (!code || codes.has(code)) {
      throw new Error(`Invalid or duplicate station record: ${properties.code}`);
    }
    codes.add(code);

    return {
      updateOne: {
        filter: { code },
        update: {
          $set: {
            code,
            name: properties.name?.trim() || code,
            state: properties.state?.trim() || null,
            zone: properties.zone?.trim() && properties.zone !== "?" ? properties.zone : null,
            location: geometry?.type === "Point" ? geometry : null,
          },
        },
        upsert: true,
      },
    };
  });

  await Station.init();
  for (let offset = 0; offset < operations.length; offset += 500) {
    await Station.bulkWrite(operations.slice(offset, offset + 500), { ordered: false });
  }

  const count = await Station.countDocuments();
  console.info(`Station seed complete: ${count} documents (${operations.length} source records).`);
}

connectDatabase()
  .then(seedStations)
  .catch((error: unknown) => {
    console.error("Station seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
