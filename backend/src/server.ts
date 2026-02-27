import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import problemRoutes from "./routes/problemRoutes";
import { seedIfDatabaseEmpty } from "./services/seedService";
import { logger } from "./utils/logger";

const app = express();
const port = Number(process.env.PORT ?? 4000);

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "cattle-shorts-backend" });
});

app.use(problemRoutes);

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  logger.error("Unhandled API error", error);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(port, () => {
  logger.info(`Server listening on port ${port}`);
  void seedIfDatabaseEmpty();
});
