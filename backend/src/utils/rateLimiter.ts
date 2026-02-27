const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class RateLimiter {
  private queue: Promise<unknown> = Promise.resolve();
  private nextAvailableAt = 0;

  constructor(private readonly minIntervalMs: number) {}

  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const now = Date.now();
      const waitMs = Math.max(0, this.nextAvailableAt - now);
      if (waitMs > 0) {
        await sleep(waitMs);
      }

      this.nextAvailableAt = Date.now() + this.minIntervalMs;
      return task();
    });

    this.queue = run.then(
      () => undefined,
      () => undefined
    );

    return run;
  }
}
