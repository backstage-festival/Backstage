import { strings } from "../../strings";

export type ApiErrorCode = "TIMEOUT" | "HTTP" | "NETWORK" | "PARSE";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number | null;

  constructor(etykieta: ApiErrorCode, text: string, status: number | null = null) {
    super(text);
    this.code = etykieta;
    this.status = status;
    this.name = "ApiError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const DEFAULT_TIMEOUT_MS = 10_000;

export async function fetchJson(
  url: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let res: Response;
    try {
      res = await fetch(url, { signal: controller.signal });
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError("TIMEOUT", strings.apiError.timeout);
      }
      throw new ApiError("NETWORK", strings.apiError.network);
    }

    if (!res.ok) {
      throw new ApiError("HTTP", strings.apiError.http(res.status), res.status);
    }

    try {
      const data: unknown = await res.json();
      return data;
    } catch {
      throw new ApiError("PARSE", strings.apiError.parse);
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (init?.signal) {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
