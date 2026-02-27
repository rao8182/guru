import { prisma } from "../utils/prisma";
import { logger } from "../utils/logger";
import { runCsvIngestion } from "./csvIngestion";

export async function seedIfDatabaseEmpty(): Promise<void> {
  const autoSeed = (process.env.AUTO_SEED ?? "true").toLowerCase() === "true";
  if (!autoSeed) {
    logger.info("AUTO_SEED disabled, skipping startup ingestion");
    return;
  }

  const count = await prisma.problem.count();
  if (count > 0) {
    logger.info(`Database already has ${count} problems, skipping seed`);
    return;
  }

  logger.info("Database empty, starting CSV ingestion seed flow");

  try {
    const summary = await runCsvIngestion();
    logger.info("Startup ingestion complete", summary);
  } catch (error) {
    logger.error("Startup ingestion failed", error);
  }
}
