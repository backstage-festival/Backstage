import { ApiError, fetchJson } from "./http";

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 500;

export function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return false;
  }
  if (error.code === "TIMEOUT" || error.code === "NETWORK") {
    return true;
  }
  if (error.code === "HTTP" && error.status !== null && error.status >= 500) {
    return true;
  }
  return false;
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRetry<T>(request: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (attempt === MAX_ATTEMPTS || !isRetryable(error)) {
        throw error;
      }
      await wait(BASE_DELAY_MS * 2 ** (attempt - 1));
    }
  }
  throw new Error("unreachable");
}

export function fetchJsonWithRetry(url: string): Promise<unknown> {
  return withRetry(() => fetchJson(url));
}
