import "dotenv/config";
import { runCsvIngestion } from "../services/csvIngestion";
import { logger } from "../utils/logger";

async function main(): Promise<void> {
  const fileArg = process.argv.find((arg) => arg.startsWith("--file="));
  const filePath = fileArg ? fileArg.replace("--file=", "") : undefined;

  const summary = await runCsvIngestion({ filePath });
  logger.info("Manual ingestion done", summary);
}

main().catch((error) => {
  logger.error("Ingestion script failed", error);
  process.exit(1);
});
