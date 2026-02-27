export type AnalyticsEvent = "problem_viewed" | "audio_played" | "liked" | "searched";

export function trackEvent(
  event: AnalyticsEvent,
  payload: Record<string, unknown>
): void {
  console.log(`[analytics] ${event}`, payload);
}
