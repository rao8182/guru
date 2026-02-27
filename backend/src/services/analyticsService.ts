import { AnalyticsEvent } from "./types";
import { logger } from "../utils/logger";

export function trackAnalytics(
  event: AnalyticsEvent,
  payload: Record<string, unknown>
): void {
  logger.info(`analytics:${event}`, payload);
}
