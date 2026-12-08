import { ApiError } from "../http";
import { isRetryable, withRetry } from "../withRetry";

describe("isRetryable", () => {
  it("ponawia TIMEOUT i NETWORK", () => {
    expect(isRetryable(new ApiError("TIMEOUT", "x"))).toBe(true);
    expect(isRetryable(new ApiError("NETWORK", "x"))).toBe(true);
  });

  it("ponawia HTTP 5xx, ale nie 4xx", () => {
    expect(isRetryable(new ApiError("HTTP", "x", 503))).toBe(true);
    expect(isRetryable(new ApiError("HTTP", "x", 404))).toBe(false);
  });

  it("nie ponawia PARSE, HTTP bez numeru ani obcych błędów", () => {
    expect(isRetryable(new ApiError("PARSE", "x"))).toBe(false);
    expect(isRetryable(new ApiError("HTTP", "x"))).toBe(false);
    expect(isRetryable(new TypeError("bug"))).toBe(false);
  });
});

describe("withRetry", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("zwraca wynik od razu, gdy pierwsza próba się uda", async () => {
    const request = jest.fn<Promise<string>, []>().mockResolvedValue("ok");

    await expect(withRetry(request)).resolves.toBe("ok");
    expect(request).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("ponawia po błędzie sieci i zwraca wynik drugiej próby", async () => {
    const request = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(new ApiError("NETWORK", "x"))
      .mockResolvedValueOnce("ok");

    const result = withRetry(request);
    await jest.advanceTimersByTimeAsync(500);

    await expect(result).resolves.toBe("ok");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("czeka 500 ms, potem 1000 ms i po 3 próbach rzuca oryginalny błąd", async () => {
    const original = new ApiError("TIMEOUT", "x");
    const request = jest.fn<Promise<string>, []>().mockRejectedValue(original);

    const result = withRetry(request).catch((e: unknown) => e);

    await jest.advanceTimersByTimeAsync(499);
    expect(request).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1000);
    expect(request).toHaveBeenCalledTimes(3);

    expect(await result).toBe(original);
  });

  it("nie ponawia błędu PARSE", async () => {
    const request = jest
      .fn<Promise<string>, []>()
      .mockRejectedValue(new ApiError("PARSE", "x"));

    await expect(withRetry(request)).rejects.toMatchObject({ code: "PARSE" });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
