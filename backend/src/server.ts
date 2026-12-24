import app from "./app";
import connectDB from "./config/db";
import env from "./config/env";
import logger from "./utils/logger";
import { seedProviders } from "./seed/provider.seed";
import { startDataPendingRecoveryWorker } from "./services/data-pending-recovery.service";

const startServer = async () => {
  try {
    // ==========================================
    // 1. VALIDATE ENVIRONMENT
    // ==========================================

    logger.info(
      `Starting server in ${env.NODE_ENV} mode...`
    );

    // ==========================================
    // 2. CONNECT TO MONGODB
    // ==========================================

    await connectDB();

    logger.info(
      "MongoDB connected successfully."
    );

    // ==========================================
    // 3. SEED ABUPAY PROVIDERS
    // ==========================================

    if (process.env.SKIP_PROVIDER_SEED !== "true") {
      await seedProviders();
    } else {
      logger.info("Provider seed skipped for local preview.");
    }

    // ==========================================
    // 4. START SERVER-SIDE PENDING DATA RECOVERY
    // ==========================================

    const dataRecoveryTimer = process.env.ENABLE_DATA_RECOVERY === "true" ? startDataPendingRecoveryWorker() : undefined;

    // ==========================================
    // 5. START HTTP SERVER
    // ==========================================

    const server = app.listen(
      env.PORT,
      () => {
        logger.info(
          `🚀 Server running on http://localhost:${env.PORT}`
        );
      }
    );

    // ==========================================
    // 6. GRACEFUL SHUTDOWN - SIGINT
    // ==========================================

    process.on("SIGINT", async () => {
      logger.info(
        "Received SIGINT. Shutting down gracefully..."
      );

      if (dataRecoveryTimer) clearInterval(dataRecoveryTimer);
      server.close(() => {
        logger.info(
          "HTTP server closed."
        );

        process.exit(0);
      });
    });

    // ==========================================
    // 7. GRACEFUL SHUTDOWN - SIGTERM
    // ==========================================

    process.on("SIGTERM", async () => {
      logger.info(
        "Received SIGTERM. Shutting down gracefully..."
      );

      if (dataRecoveryTimer) clearInterval(dataRecoveryTimer);
      server.close(() => {
        logger.info(
          "HTTP server closed."
        );

        process.exit(0);
      });
    });

  } catch (error) {
    // ==========================================
    // STARTUP ERROR
    // ==========================================

    logger.error(
      error instanceof Error
        ? error.stack || error.message
        : String(error)
    );

    process.exit(1);
  }
};

// ==========================================
// START APPLICATION
// ==========================================

startServer();
