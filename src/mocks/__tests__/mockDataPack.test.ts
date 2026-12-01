import {
  failNextDownload,
  mockDataPackDeps,
  mockDataPackEventId,
  resetMockDataPack,
  setMockDownloadSpeed,
} from "../mockDataPack";

const download = (kind: "map" | "weather", resumeFromBytes = 0) => {
  const controller = new AbortController();
  const onBytes = jest.fn<void, [number]>();
  const result = mockDataPackDeps.downloadDataset(mockDataPackEventId, kind, {
    signal: controller.signal,
    resumeFromBytes,
    onBytes,
  });
  return { controller, onBytes, result };
};

describe("mockDataPack", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetMockDataPack();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("starts like E02a: line-up stale, the rest not downloaded", async () => {
    const loading = mockDataPackDeps.loadDatasets(mockDataPackEventId);
    jest.runOnlyPendingTimers();
    const datasets = await loading;

    expect(datasets.map((d) => [d.kind, d.downloadedAt !== null, d.stale])).toEqual([
      ["lineup", true, true],
      ["map", false, false],
      ["stops", false, false],
      ["departures", false, false],
      ["weather", false, false],
    ]);
  });

  it("reports bytes in chunks, resumes and saves downloadedAt", async () => {
    setMockDownloadSpeed(1_000_000);
    const { onBytes, result } = download("map", 17_800_000);

    jest.advanceTimersByTime(100);
    expect(onBytes).toHaveBeenLastCalledWith(17_900_000);
    jest.advanceTimersByTime(100);
    await expect(result).resolves.toEqual({ downloadedAt: expect.any(String) });

    const loading = mockDataPackDeps.loadDatasets(mockDataPackEventId);
    jest.runOnlyPendingTimers();
    expect((await loading).find((d) => d.kind === "map")?.downloadedAt).not.toBeNull();
  });

  it("rejects with AbortError on abort", async () => {
    const { controller, result } = download("map");

    controller.abort();

    await expect(result).rejects.toMatchObject({ name: "AbortError" });
  });

  it("failNextDownload(kind) drops the connection at ~64 % of that dataset once", async () => {
    setMockDownloadSpeed(18_000_000);
    failNextDownload("map");
    const weather = download("weather");
    jest.advanceTimersByTime(100);
    await expect(weather.result).resolves.toBeDefined();

    const map = download("map");
    jest.advanceTimersByTime(1_000);

    await expect(map.result).rejects.toMatchObject({ name: "NetworkError" });
    expect(map.onBytes).toHaveBeenLastCalledWith(18_000_000 * 0.64);
  });
});
