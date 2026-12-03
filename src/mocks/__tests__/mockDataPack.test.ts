import type { PackageProgress } from "@/store/dataPackStore";

import {
  DEFAULT_MOCK_STEP_DELAY_MS,
  failNextDownload,
  mockDataPackDeps,
  mockDataPackEventId,
  resetMockDataPack,
  saveNextDespiteAbort,
  setMockStepDelay,
} from "../mockDataPack";

const loadInfo = async () => {
  const loading = mockDataPackDeps.loadPackageInfo(mockDataPackEventId);
  await jest.runOnlyPendingTimersAsync();
  return loading;
};

describe("mockDataPack", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetMockDataPack();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("starts like E02a: package downloaded on 28.06, 19:12 and stale", async () => {
    await expect(loadInfo()).resolves.toEqual({ downloadedAt: "2027-06-28T19:12:00+02:00", stale: true });
  });

  it("reports the six steps in order, one per step delay, and saves at the end", async () => {
    const progress: PackageProgress[] = [];
    const result = mockDataPackDeps.downloadPackage(mockDataPackEventId, (p) => progress.push(p));

    await jest.advanceTimersByTimeAsync(DEFAULT_MOCK_STEP_DELAY_MS);
    expect(progress).toEqual([{ step: "event", completed: 1, total: 6 }]);
    await jest.advanceTimersByTimeAsync(DEFAULT_MOCK_STEP_DELAY_MS * 5);
    await expect(result).resolves.toBeUndefined();

    expect(progress.map((p) => [p.step, p.completed])).toEqual([
      ["event", 1],
      ["stops", 2],
      ["departures", 3],
      ["alerts", 4],
      ["weather", 5],
      ["saving", 6],
    ]);
    const saved = await loadInfo();
    expect(saved.stale).toBe(false);
    expect(saved.downloadedAt).not.toBe("2027-06-28T19:12:00+02:00");
  });

  it("failNextDownload(step) drops the connection during that step once, saving nothing", async () => {
    setMockStepDelay(10);
    failNextDownload("departures");
    const onProgress = jest.fn<void, [PackageProgress]>();
    const failing = mockDataPackDeps.downloadPackage(mockDataPackEventId, onProgress);
    const rejected = expect(failing).rejects.toMatchObject({ name: "NetworkError" });
    await jest.advanceTimersByTimeAsync(100);
    await rejected;

    expect(onProgress.mock.calls.map(([p]) => p.step)).toEqual(["event", "stops"]);
    expect((await loadInfo()).stale).toBe(true);

    const next = mockDataPackDeps.downloadPackage(mockDataPackEventId, () => undefined);
    await jest.advanceTimersByTimeAsync(100);
    await expect(next).resolves.toBeUndefined();
  });

  it("an abort throws AbortError (an Error, not DOMException) and saves nothing", async () => {
    setMockStepDelay(10);
    const controller = new AbortController();
    const onProgress = jest.fn<void, [PackageProgress]>();
    const download = mockDataPackDeps.downloadPackage(mockDataPackEventId, onProgress, controller.signal);
    const rejected = expect(download).rejects.toMatchObject({ name: "AbortError" });
    await jest.advanceTimersByTimeAsync(10);
    controller.abort();
    await jest.advanceTimersByTimeAsync(10);
    await rejected;

    await expect(download.catch((error: unknown) => error instanceof Error)).resolves.toBe(true);
    expect(onProgress.mock.calls.map(([p]) => p.step)).toEqual(["event"]);
    expect(await loadInfo()).toEqual({ downloadedAt: "2027-06-28T19:12:00+02:00", stale: true });
  });

  it("an abort during the last step (before the write) saves nothing", async () => {
    setMockStepDelay(10);
    const controller = new AbortController();
    const onProgress = jest.fn<void, [PackageProgress]>();
    const download = mockDataPackDeps.downloadPackage(mockDataPackEventId, onProgress, controller.signal);
    const rejected = expect(download).rejects.toMatchObject({ name: "AbortError" });
    await jest.advanceTimersByTimeAsync(50);
    expect(onProgress).toHaveBeenLastCalledWith({ step: "weather", completed: 5, total: 6 });
    controller.abort();
    await jest.advanceTimersByTimeAsync(10);
    await rejected;

    expect((await loadInfo()).stale).toBe(true);
  });

  it("saveNextDespiteAbort: the next download saves although aborted (race), once", async () => {
    setMockStepDelay(10);
    saveNextDespiteAbort();
    const controller = new AbortController();
    const download = mockDataPackDeps.downloadPackage(mockDataPackEventId, () => undefined, controller.signal);
    controller.abort();
    await jest.advanceTimersByTimeAsync(60);
    await expect(download).resolves.toBeUndefined();
    expect((await loadInfo()).stale).toBe(false);

    const again = mockDataPackDeps.downloadPackage(mockDataPackEventId, () => undefined, controller.signal);
    const rejected = expect(again).rejects.toMatchObject({ name: "AbortError" });
    await jest.advanceTimersByTimeAsync(10);
    await rejected;
  });

  it("knows no other event", async () => {
    const loading = mockDataPackDeps.loadPackageInfo("other");
    await jest.runOnlyPendingTimersAsync();
    await expect(loading).resolves.toEqual({ downloadedAt: null, stale: false });
  });
});
