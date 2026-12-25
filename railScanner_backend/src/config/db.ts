import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "./logger.js";

export async function connectDatabase(): Promise<void> {
  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 });
    logger.info("Connected to MongoDB");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    logger.error(`Unable to connect to MongoDB: ${reason}`);
    throw new Error(`Unable to connect to MongoDB: ${reason}`, { cause: error });
  }
}
