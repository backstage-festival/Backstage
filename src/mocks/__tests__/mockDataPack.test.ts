import type { PackageProgress } from "@/store/dataPackStore";

import {
  DEFAULT_MOCK_STEP_DELAY_MS,
  failNextDownload,
  mockDataPackDeps,
  mockDataPackEventId,
  resetMockDataPack,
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

  it("knows no other event", async () => {
    const loading = mockDataPackDeps.loadPackageInfo("other");
    await jest.runOnlyPendingTimersAsync();
    await expect(loading).resolves.toEqual({ downloadedAt: null, stale: false });
  });
});
