const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface RetryOptions {
  maxAttempts?: number;
  delayMs?: number;
  onRetry?: (attempt: number, error: unknown) => void;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const delayMs = options.delayMs ?? 800;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      const canRetry =
        attempt < maxAttempts &&
        (options.shouldRetry ? options.shouldRetry(error, attempt) : true);

      if (canRetry) {
        options.onRetry?.(attempt, error);
        await sleep(delayMs * attempt);
        continue;
      }

      throw error;
    }
  }

  throw new Error("Retry loop exited unexpectedly");
}
