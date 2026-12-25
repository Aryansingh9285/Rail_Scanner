import mongoose from "mongoose";
import { app } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";

async function startServer(): Promise<void> {
 
  await connectDatabase();

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, " Server started Successfully");
  });

  server.on("error", (error) => {
    logger.error({ err: error }, "Server failed");
    process.exitCode = 1;
  });

  let isShuttingDown = false;

  function shutdown(signal: string): void {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info({ signal }, "Shutting down");
    server.close(async (error) => {
      if (error) {
        logger.error({ err: error }, "HTTP server shutdown failed");
        process.exitCode = 1;
      }

      try {
        await mongoose.disconnect();
        logger.info("MongoDB connection closed");
      } catch (disconnectError) {
        logger.error({ err: disconnectError }, "MongoDB shutdown failed");
        process.exitCode = 1;
      }
    });
  }

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((error) => {
  logger.error({ err: error }, "Server startup failed");
  process.exitCode = 1;
});
