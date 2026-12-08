import type {
  DownloadProgress,
  DownloadStep,
  EventPackageDownloader,
} from "@/infrastructure/sync/EventPackageDownloader";

import {
  createDataPackStore,
  type DataPackData,
  type DataPackStoreDeps,
  type DatasetKind,
  PACKAGE_ROWS,
  PACKAGE_STEPS,
  type PackageInfo,
  type PackageProgress,
  type PackageStep,
  rowsDuring,
  selectDataset,
  selectDoneCount,
  selectPackagePercent,
  selectSyncProgress,
  shouldAutoStartAfterLoad,
  shouldReloadLineup,
  stepsPercent,
} from "../dataPackStore";
import { type Deferred, deferred } from "../testing/deferred";

const EVENT = "event-1";
const OLD = "2027-06-28T19:12:00+02:00";
const SAVED = "2027-06-30T14:02:00+02:00";
const E02A: PackageInfo = { downloadedAt: OLD, stale: true };
const NEVER: PackageInfo = { downloadedAt: null, stale: false };
const FRESH: PackageInfo = { downloadedAt: SAVED, stale: false };
const STALE_ROWS = "lineup:stale stops:stale departures:stale weather:stale";
const FIRST_ROW_DOWNLOADING = "lineup:downloading stops:waiting departures:waiting weather:waiting";

const namedError = (name: string): Error => {
  const error = new Error(name);
  error.name = name;
  return error;
};
const networkError = () => namedError("NetworkError");
const abortError = () => namedError("AbortError");

/** Lets pending promise callbacks run. */
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

const states = (state: Pick<DataPackData, "datasets">): string =>
  state.datasets.map((entry) => `${entry.kind}:${entry.state}`).join(" ");

const progressOf = (step: PackageStep, total = PACKAGE_STEPS.length): PackageProgress => ({
  step,
  completed: PACKAGE_STEPS.indexOf(step) + 1,
  total,
});

interface Call {
  readonly result: Deferred<void>;
  readonly onProgress: (progress: PackageProgress) => void;
  readonly signal: AbortSignal | undefined;
}

describe("dataPackStore", () => {
  let loadPackageInfo: jest.Mock<Promise<PackageInfo>, [string]>;
  let calls: Call[];
  let downloadPackage: jest.Mock<
    Promise<void>,
    [string, (progress: PackageProgress) => void, AbortSignal | undefined]
  >;
  let deps: DataPackStoreDeps;

  const last = (): Call => {
    const call = calls[calls.length - 1];
    if (call === undefined) throw new Error("no download call");
    return call;
  };

  const setup = async (info: PackageInfo = E02A) => {
    loadPackageInfo.mockResolvedValueOnce(info);
    const store = createDataPackStore(deps);
    await store.getState().load(EVENT);
    return store;
  };

  /** Reports every step up to and including `step`. */
  const reportUntil = (step: PackageStep, call = last()) => {
    for (const each of PACKAGE_STEPS.slice(0, PACKAGE_STEPS.indexOf(step) + 1)) call.onProgress(progressOf(each));
  };

  /** Ends the download and the read of the saved date. */
  const succeed = async (saved: PackageInfo = FRESH) => {
    reportUntil("saving");
    loadPackageInfo.mockResolvedValueOnce(saved);
    last().result.resolve();
    await flush();
  };

  /** Starts and fails during the step after `lastReported` (null = during "event"). */
  const failAfter = async (store: Awaited<ReturnType<typeof setup>>, lastReported: PackageStep | null) => {
    const result = store.getState().start();
    if (lastReported !== null) reportUntil(lastReported);
    last().result.reject(networkError());
    await result;
  };

  beforeEach(() => {
    loadPackageInfo = jest.fn<Promise<PackageInfo>, [string]>();
    calls = [];
    downloadPackage = jest.fn((_eventId, onProgress, signal) => {
      const result = deferred<void>();
      calls.push({ result, onProgress, signal });
      return result.promise;
    });
    deps = { loadPackageInfo, downloadPackage };
  });

  describe("contract", () => {
    it("takes EventPackageDownloader.download without an adapter (no signal yet)", () => {
      // Compile-time check: the downloader's signature fits the dependency.
      const realDownload: EventPackageDownloader["download"] = async () => undefined;
      const dependency: DataPackStoreDeps["downloadPackage"] = realDownload;
      const step: PackageStep = "alerts" satisfies DownloadStep;
      const back: DownloadStep = step;
      const progress: DownloadProgress = progressOf(back);
      const fromDownloader: PackageProgress = progress;

      expect(dependency).toBe(realDownload);
      expect(fromDownloader).toEqual({ step: "alerts", completed: 4, total: 6 });
    });

    it("takes a download that accepts the abort signal (Dominik's change)", () => {
      const withSignal = async (
        _eventId: string,
        _onProgress?: (progress: DownloadProgress) => void,
        signal?: AbortSignal,
      ): Promise<void> => {
        if (signal?.aborted) throw abortError();
      };
      const dependency: DataPackStoreDeps["downloadPackage"] = withSignal;

      expect(dependency).toBe(withSignal);
    });

    it("passes an AbortSignal to the download", async () => {
      const store = await setup();
      void store.getState().start();

      expect(downloadPackage).toHaveBeenCalledWith(EVENT, expect.any(Function), expect.any(AbortSignal));
      expect(last().signal?.aborted).toBe(false);
    });

    it("lists the rows in one place: line-up, stops, departures (+ alerts), weather – no map", () => {
      expect(PACKAGE_ROWS.map((row) => [row.kind, row.steps.join("+")])).toEqual([
        ["lineup", "event"],
        ["stops", "stops"],
        ["departures", "departures+alerts"],
        ["weather", "weather"],
      ]);
    });
  });

  describe("load", () => {
    it("maps the package info to every row: missing / stale / done", async () => {
      const never = await setup(NEVER);
      expect(loadPackageInfo).toHaveBeenCalledWith(EVENT);
      expect(states(never.getState())).toBe("lineup:missing stops:missing departures:missing weather:missing");
      expect(never.getState()).toMatchObject({ phase: "idle", completedSteps: 0, totalSteps: 6, lastStop: null });

      const stale = await setup(E02A);
      expect(states(stale.getState())).toBe(STALE_ROWS);
      expect(stale.getState()).toMatchObject({ phase: "idle", downloadedAt: OLD, stale: true });

      const fresh = await setup(FRESH);
      expect(fresh.getState()).toMatchObject({ phase: "done", downloadedAt: SAVED });
      expect(selectDoneCount(fresh.getState())).toBe(4);
    });

    it("sets lastError when reading fails", async () => {
      loadPackageInfo.mockRejectedValueOnce(new Error("db"));
      const store = createDataPackStore(deps);

      await expect(store.getState().load(EVENT)).resolves.toBe(false);

      expect(store.getState()).toMatchObject({ phase: "idle", lastError: { kind: "loadFailed" }, datasets: [] });
    });

    it("drops an older load that ends after a newer one", async () => {
      const first = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(first.promise).mockResolvedValueOnce(FRESH);
      const store = createDataPackStore(deps);

      const older = store.getState().load(EVENT);
      await store.getState().load(EVENT);
      first.resolve(NEVER);

      await expect(older).resolves.toBe(false);
      expect(store.getState().downloadedAt).toBe(SAVED);
    });

    it("is refused while downloading", async () => {
      const store = await setup();
      void store.getState().start();

      await expect(store.getState().load(EVENT)).resolves.toBe(false);
      expect(loadPackageInfo).toHaveBeenCalledTimes(1);
    });

    it("another event starts from scratch", async () => {
      const store = await setup(FRESH);
      loadPackageInfo.mockResolvedValueOnce(NEVER);

      const loading = store.getState().load("event-2");
      expect(store.getState()).toMatchObject({ eventId: "event-2", phase: "loading", datasets: [], downloadedAt: null });
      await loading;

      expect(states(store.getState())).toBe("lineup:missing stops:missing departures:missing weather:missing");
    });
  });

  describe("start", () => {
    it("makes the first row downloading before any progress, the rest waiting", async () => {
      const store = await setup();

      void store.getState().start();

      expect(store.getState()).toMatchObject({
        phase: "downloading",
        saving: false,
        lastError: null,
        completedSteps: 0,
        totalSteps: 6,
      });
      expect(states(store.getState())).toBe(FIRST_ROW_DOWNLOADING);
      expect(selectPackagePercent(store.getState())).toBe(0);
    });

    it("moves the rows and the steps after each step; departures is done after alerts", async () => {
      const store = await setup();
      void store.getState().start();
      const after: Record<string, string> = {};

      for (const step of PACKAGE_STEPS) {
        last().onProgress(progressOf(step));
        const s = store.getState();
        after[step] = `${states(s)} | saving:${String(s.saving)} | ${selectPackagePercent(s)}%`;
      }

      expect(after).toEqual({
        event: "lineup:done stops:downloading departures:waiting weather:waiting | saving:false | 17%",
        stops: "lineup:done stops:done departures:downloading weather:waiting | saving:false | 33%",
        departures: "lineup:done stops:done departures:downloading weather:waiting | saving:false | 50%",
        alerts: "lineup:done stops:done departures:done weather:downloading | saving:false | 67%",
        weather: "lineup:done stops:done departures:done weather:done | saving:true | 83%",
        saving: "lineup:done stops:done departures:done weather:done | saving:true | 100%",
      });
      // Still downloading until the promise resolves.
      expect(store.getState().phase).toBe("downloading");
      expect(selectSyncProgress(store.getState())).toEqual({ done: 4, total: 4 });
    });

    it("takes totalSteps from the progress", async () => {
      const store = await setup();
      void store.getState().start();

      last().onProgress(progressOf("stops", 4));

      expect(store.getState()).toMatchObject({ completedSteps: 2, totalSteps: 4 });
      expect(selectPackagePercent(store.getState())).toBe(50);
    });

    it("on success reads the saved date back: phase done, every row done", async () => {
      const store = await setup();
      void store.getState().start();

      await succeed();

      expect(loadPackageInfo).toHaveBeenCalledTimes(2);
      expect(store.getState()).toMatchObject({ phase: "done", saving: false, downloadedAt: SAVED, stale: false });
      expect(states(store.getState())).toBe("lineup:done stops:done departures:done weather:done");
    });

    it("uses the clock when the saved date cannot be read", async () => {
      jest.useFakeTimers({ now: new Date("2027-06-30T12:00:00.000Z") });
      try {
        const store = await setup();
        const result = store.getState().start();
        reportUntil("saving");
        loadPackageInfo.mockRejectedValueOnce(new Error("db"));
        last().result.resolve();

        await expect(result).resolves.toBe(true);
        expect(store.getState()).toMatchObject({ phase: "done", downloadedAt: "2027-06-30T12:00:00.000Z" });
      } finally {
        jest.useRealTimers();
      }
    });

    it("is refused while downloading and without an event", async () => {
      const store = await setup();
      void store.getState().start();
      await expect(store.getState().start()).resolves.toBe(false);
      expect(downloadPackage).toHaveBeenCalledTimes(1);

      const empty = createDataPackStore(deps);
      await expect(empty.getState().start()).resolves.toBe(false);
      expect(empty.getState().lastError).toEqual({ kind: "notLoaded" });
    });

    it("is refused when load() failed (no rows to come back to)", async () => {
      loadPackageInfo.mockRejectedValueOnce(new Error("db"));
      const store = createDataPackStore(deps);
      await store.getState().load(EVENT);

      await expect(store.getState().start()).resolves.toBe(false);
      expect(downloadPackage).not.toHaveBeenCalled();
    });

    it("downloads again when the package is already fresh", async () => {
      const store = await setup(FRESH);

      void store.getState().start();

      expect(downloadPackage).toHaveBeenCalledTimes(1);
      expect(states(store.getState())).toBe(FIRST_ROW_DOWNLOADING);
    });
  });

  describe("failure", () => {
    // Last step reported before the failure → the row in progress and the steps done.
    const cases: readonly (readonly [PackageStep | null, DatasetKind | null, number])[] = [
      [null, "lineup", 0],
      ["event", "stops", 1],
      ["stops", "departures", 2],
      ["departures", "departures", 3],
      ["alerts", "weather", 4],
      ["weather", null, 5],
    ];

    it.each(cases)("after %s: rows back, %s marked failed, %s steps in the error", async (lastReported, failedRow, steps) => {
      const store = await setup();

      await failAfter(store, lastReported);

      expect(store.getState()).toMatchObject({
        phase: "failed",
        saving: false,
        downloadedAt: OLD,
        stale: true,
        lastError: { kind: "network", failedRow, completedSteps: steps, totalSteps: 6 },
      });
      expect(states(store.getState())).toBe(
        PACKAGE_ROWS.map((row) => `${row.kind}:${row.kind === failedRow ? "failed" : "stale"}`).join(" "),
      );
    });

    it("tells a network error from any other", async () => {
      const store = await setup();
      const typeError = store.getState().start();
      last().result.reject(new TypeError("Network request failed"));
      await typeError;
      expect(store.getState().lastError).toMatchObject({ kind: "network", failedRow: "lineup" });

      const other = store.getState().retry();
      last().onProgress(progressOf("event"));
      last().result.reject(new Error("bad json"));
      await other;
      expect(store.getState().lastError).toMatchObject({ kind: "unknown", failedRow: "stops", completedSteps: 1 });
    });

    it("an AbortError nobody asked for is a failure, not a stop", async () => {
      const store = await setup();
      const result = store.getState().start();
      last().result.reject(abortError());
      await result;

      expect(store.getState()).toMatchObject({ phase: "failed", lastError: { kind: "unknown" }, lastStop: null });
    });

    it("never-downloaded rows go back to missing, the broken one to failed", async () => {
      const store = await setup(NEVER);

      await failAfter(store, "stops");

      expect(states(store.getState())).toBe("lineup:missing stops:missing departures:failed weather:missing");
    });

    it("retry() starts from scratch", async () => {
      const store = await setup();
      await failAfter(store, "alerts");

      void store.getState().retry();

      expect(downloadPackage).toHaveBeenCalledTimes(2);
      expect(store.getState()).toMatchObject({ phase: "downloading", lastError: null, completedSteps: 0 });
      expect(states(store.getState())).toBe(FIRST_ROW_DOWNLOADING);
      await succeed();
      expect(store.getState().phase).toBe("done");
    });

    it("a merging load() after a failure keeps phase failed, the error and the failed row", async () => {
      const store = await setup();
      await failAfter(store, "stops");
      const reload = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(reload.promise);

      const loading = store.getState().load(EVENT);
      expect(store.getState()).toMatchObject({ phase: "loading", lastError: { failedRow: "departures" } });
      reload.resolve(E02A);
      await loading;

      expect(store.getState()).toMatchObject({
        phase: "failed",
        lastError: { kind: "network", failedRow: "departures", completedSteps: 2 },
      });
      expect(states(store.getState())).toBe("lineup:stale stops:stale departures:failed weather:stale");
    });

    it("a load() error after a failure keeps phase failed and shows loadFailed", async () => {
      const store = await setup();
      await failAfter(store, null);
      loadPackageInfo.mockRejectedValueOnce(new Error("db"));

      await store.getState().load(EVENT);

      expect(store.getState()).toMatchObject({ phase: "failed", lastError: { kind: "loadFailed" } });
    });
  });

  describe("stop", () => {
    /** Started, `reported` steps done. */
    const downloadingStore = async (reported: PackageStep | null = "departures", info = E02A) => {
      const store = await setup(info);
      const result = store.getState().start();
      if (reported !== null) reportUntil(reported);
      return { store, result, first: last() };
    };

    it("changes the state synchronously, before the abort reaches the download", async () => {
      const { store, first } = await downloadingStore();
      let atAbort: DataPackData | null = null;
      first.signal?.addEventListener("abort", () => {
        atAbort = store.getState();
      });

      store.getState().stop();

      expect(first.signal?.aborted).toBe(true);
      expect(atAbort).toMatchObject({
        phase: "stopped",
        saving: false,
        lastStop: { completedSteps: 3, totalSteps: 6 },
      });
      // Nothing is saved: every row back to the package on the phone, none failed.
      expect(states(store.getState())).toBe(STALE_ROWS);
    });

    it("also while saving", async () => {
      const { store } = await downloadingStore("weather");

      store.getState().stop();

      expect(store.getState()).toMatchObject({ phase: "stopped", saving: false, lastStop: { completedSteps: 5 } });
    });

    it("ignores late progress and the AbortError that follows", async () => {
      const { store, result, first } = await downloadingStore();

      store.getState().stop();
      first.onProgress(progressOf("alerts"));
      first.result.reject(abortError());

      await expect(result).resolves.toBe(false);
      expect(store.getState()).toMatchObject({
        phase: "stopped",
        lastError: null,
        completedSteps: 3,
        lastStop: { completedSteps: 3, totalSteps: 6 },
      });
      expect(states(store.getState())).toBe(STALE_ROWS);
    });

    it("start right after stop: the UI switches at once, the second download waits for the first", async () => {
      const { store, first } = await downloadingStore();
      store.getState().stop();

      const second = store.getState().start();

      expect(store.getState()).toMatchObject({ phase: "downloading", lastStop: null, completedSteps: 0 });
      expect(states(store.getState())).toBe(FIRST_ROW_DOWNLOADING);
      await flush();
      expect(downloadPackage).toHaveBeenCalledTimes(1);

      first.result.reject(abortError());
      await flush();
      expect(downloadPackage).toHaveBeenCalledTimes(2);
      expect(store.getState().phase).toBe("downloading");

      await succeed();
      await expect(second).resolves.toBe(true);
    });

    it("stop while the next run waits ends that run without downloading", async () => {
      const { store, first } = await downloadingStore();
      store.getState().stop();
      const second = store.getState().start();

      store.getState().stop();
      first.result.reject(abortError());

      await expect(second).resolves.toBe(false);
      expect(downloadPackage).toHaveBeenCalledTimes(1);
      expect(store.getState()).toMatchObject({ phase: "stopped", lastStop: { completedSteps: 0 } });
    });

    it("reset while the next run waits ends that run without downloading", async () => {
      const { store, first } = await downloadingStore();
      store.getState().stop();
      const second = store.getState().start();

      store.getState().reset();
      first.result.reject(abortError());

      await expect(second).resolves.toBe(false);
      expect(downloadPackage).toHaveBeenCalledTimes(1);
      expect(store.getState().phase).toBe("idle");
    });

    it("race: the stopped download saved anyway, nothing started since → done", async () => {
      const { store, first } = await downloadingStore("weather");
      store.getState().stop();

      reportUntil("saving", first);
      loadPackageInfo.mockResolvedValueOnce(FRESH);
      first.result.resolve();
      await flush();

      expect(store.getState()).toMatchObject({
        phase: "done",
        downloadedAt: SAVED,
        stale: false,
        lastStop: null,
        lastError: null,
      });
      expect(states(store.getState())).toBe("lineup:done stops:done departures:done weather:done");
    });

    it("race: the stopped download saved anyway while a new run goes → its rows and phase stay", async () => {
      const { store, first } = await downloadingStore("weather");
      store.getState().stop();
      void store.getState().start();

      loadPackageInfo.mockResolvedValueOnce(FRESH);
      first.result.resolve();
      await flush();

      expect(downloadPackage).toHaveBeenCalledTimes(2);
      expect(store.getState()).toMatchObject({ phase: "downloading", downloadedAt: SAVED, stale: false });
      expect(states(store.getState())).toBe(FIRST_ROW_DOWNLOADING);
    });

    it("start and retry clear lastStop", async () => {
      const { store, first } = await downloadingStore();
      store.getState().stop();
      first.result.reject(abortError());
      await flush();

      void store.getState().retry();

      expect(store.getState().lastStop).toBeNull();
    });

    it("is a no-op outside downloading (but disarms auto-start)", async () => {
      const store = await setup();
      store.getState().armAutoStart();
      const before = store.getState();

      store.getState().stop();

      expect(store.getState()).toEqual({ ...before, autoStartArmed: false });
      expect(store.getState().phase).toBe("idle");
    });

    it("a merging load() keeps phase stopped and lastStop", async () => {
      const { store, first } = await downloadingStore();
      store.getState().stop();
      first.result.reject(abortError());
      await flush();
      loadPackageInfo.mockResolvedValueOnce(E02A);

      await store.getState().load(EVENT);

      expect(store.getState()).toMatchObject({ phase: "stopped", lastStop: { completedSteps: 3 } });
      expect(states(store.getState())).toBe(STALE_ROWS);
    });
  });

  describe("reset", () => {
    it("during a download aborts it, drops late progress and the result", async () => {
      const store = await setup();
      const result = store.getState().start();
      last().onProgress(progressOf("event"));

      store.getState().reset();
      expect(last().signal?.aborted).toBe(true);
      last().onProgress(progressOf("stops"));
      last().result.resolve();

      await expect(result).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ eventId: null, phase: "idle", datasets: [], saving: false });
      expect(loadPackageInfo).toHaveBeenCalledTimes(1);
    });

    it("during a download drops a late failure", async () => {
      const store = await setup();
      const result = store.getState().start();

      store.getState().reset();
      last().result.reject(abortError());

      await expect(result).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ phase: "idle", lastError: null });
    });

    it("while the saved date is read drops it", async () => {
      const store = await setup();
      const result = store.getState().start();
      reportUntil("saving");
      const saved = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(saved.promise);
      last().result.resolve();
      await flush();

      store.getState().reset();
      saved.resolve(FRESH);

      await expect(result).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ phase: "idle", downloadedAt: null });
    });

    it("during load() drops the late answer", async () => {
      const reload = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(reload.promise);
      const store = createDataPackStore(deps);
      const loading = store.getState().load(EVENT);

      store.getState().reset();
      reload.resolve(E02A);

      await expect(loading).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ eventId: null, phase: "idle", datasets: [] });
    });

    it("the next download waits for the aborted one to end", async () => {
      const store = await setup();
      void store.getState().start();
      const first = last();
      store.getState().reset();
      loadPackageInfo.mockResolvedValueOnce(E02A);
      await store.getState().load(EVENT);

      void store.getState().start();
      await flush();
      expect(store.getState().phase).toBe("downloading");
      expect(downloadPackage).toHaveBeenCalledTimes(1);

      first.result.reject(abortError());
      await flush();
      expect(downloadPackage).toHaveBeenCalledTimes(2);
    });
  });

  describe("auto-start when the network is back", () => {
    it("arm / disarm toggle the flag", async () => {
      const store = await setup();

      store.getState().armAutoStart();
      expect(store.getState().autoStartArmed).toBe(true);
      store.getState().disarmAutoStart();
      expect(store.getState().autoStartArmed).toBe(false);
    });

    it("startIfArmed starts once and disarms", async () => {
      const store = await setup();
      store.getState().armAutoStart();

      void store.getState().startIfArmed();

      expect(store.getState()).toMatchObject({ phase: "downloading", autoStartArmed: false });
      await expect(store.getState().startIfArmed()).resolves.toBe(false);
      expect(downloadPackage).toHaveBeenCalledTimes(1);
    });

    it("startIfArmed does nothing when not armed", async () => {
      const store = await setup();

      await expect(store.getState().startIfArmed()).resolves.toBe(false);

      expect(store.getState().phase).toBe("idle");
      expect(downloadPackage).not.toHaveBeenCalled();
    });

    it("start and retry disarm", async () => {
      const store = await setup();
      store.getState().armAutoStart();
      const failing = store.getState().start();
      expect(store.getState().autoStartArmed).toBe(false);
      last().result.reject(networkError());
      await failing;

      store.getState().armAutoStart();
      void store.getState().retry();

      expect(store.getState().autoStartArmed).toBe(false);
    });

    it("reset disarms", async () => {
      const store = await setup();
      store.getState().armAutoStart();

      store.getState().reset();

      expect(store.getState().autoStartArmed).toBe(false);
    });

    it("a reload of the same event keeps it armed, another event disarms", async () => {
      const store = await setup();
      store.getState().armAutoStart();
      loadPackageInfo.mockResolvedValueOnce(E02A);
      await store.getState().load(EVENT);
      expect(store.getState().autoStartArmed).toBe(true);

      loadPackageInfo.mockResolvedValueOnce(E02A);
      await store.getState().load("event-2");
      expect(store.getState().autoStartArmed).toBe(false);
    });
  });

  describe("auto-start and load()", () => {
    const loadingStore = async () => {
      const store = await setup();
      store.getState().armAutoStart();
      const reload = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(reload.promise);
      const loading = store.getState().load(EVENT);
      return { store, reload, loading };
    };

    it("startIfArmed during load() is rejected and keeps it armed", async () => {
      const { store, reload, loading } = await loadingStore();

      await expect(store.getState().startIfArmed()).resolves.toBe(false);

      expect(store.getState()).toMatchObject({ phase: "loading", autoStartArmed: true });
      expect(downloadPackage).not.toHaveBeenCalled();
      reload.resolve(E02A);
      await loading;
    });

    it("start() during load() is rejected and does not disarm", async () => {
      const { store, reload, loading } = await loadingStore();

      await expect(store.getState().start()).resolves.toBe(false);

      expect(store.getState().autoStartArmed).toBe(true);
      reload.resolve(E02A);
      await loading;
      expect(store.getState().autoStartArmed).toBe(true);
    });

    it("start() before any load (no event) does not disarm", async () => {
      const store = createDataPackStore(deps);
      store.getState().armAutoStart();

      await expect(store.getState().start()).resolves.toBe(false);

      expect(store.getState().autoStartArmed).toBe(true);
    });

    it("startIfArmed after load() starts and disarms", async () => {
      const { store, reload, loading } = await loadingStore();
      reload.resolve(E02A);
      await loading;

      void store.getState().startIfArmed();

      expect(store.getState()).toMatchObject({ phase: "downloading", autoStartArmed: false });
      expect(downloadPackage).toHaveBeenCalledTimes(1);
    });
  });

  describe("shouldAutoStartAfterLoad", () => {
    const loading = { phase: "loading" as const };
    const armedIdle = { phase: "idle" as const, autoStartArmed: true };

    it("is true when a load ends, armed and online", () => {
      expect(shouldAutoStartAfterLoad(loading, armedIdle, true)).toBe(true);
      expect(shouldAutoStartAfterLoad(loading, { phase: "failed", autoStartArmed: true }, true)).toBe(true);
    });

    it("is false while still loading or when the phase did not come from loading", () => {
      expect(shouldAutoStartAfterLoad(loading, { phase: "loading", autoStartArmed: true }, true)).toBe(false);
      expect(shouldAutoStartAfterLoad({ phase: "idle" }, armedIdle, true)).toBe(false);
      expect(shouldAutoStartAfterLoad({ phase: "failed" }, armedIdle, true)).toBe(false);
    });

    it("is false when not armed", () => {
      expect(shouldAutoStartAfterLoad(loading, { phase: "idle", autoStartArmed: false }, true)).toBe(false);
    });

    it("is false offline or with an unknown network", () => {
      expect(shouldAutoStartAfterLoad(loading, armedIdle, false)).toBe(false);
      expect(shouldAutoStartAfterLoad(loading, armedIdle, null)).toBe(false);
    });

    it("drives a subscription: the network back during load() starts once the load ends", async () => {
      const store = await setup();
      store.getState().armAutoStart();
      const reload = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(reload.promise);
      const pending = store.getState().load(EVENT);
      let online: boolean | null = false;
      const unsubscribe = store.subscribe((state, previous) => {
        if (shouldAutoStartAfterLoad(previous, state, online)) void store.getState().startIfArmed();
      });

      online = true; // onOnline's startIfArmed() would be rejected now (loading)
      reload.resolve(E02A);
      await pending;
      unsubscribe();

      expect(store.getState()).toMatchObject({ phase: "downloading", autoStartArmed: false });
      expect(downloadPackage).toHaveBeenCalledTimes(1);
    });
  });

  describe("shouldReloadLineup (line-up read again after a saved package)", () => {
    it("only when a download ends in done – also one that won the race against stop()", () => {
      expect(shouldReloadLineup({ phase: "downloading" }, { phase: "done" })).toBe(true);
      expect(shouldReloadLineup({ phase: "stopped" }, { phase: "done" })).toBe(true);
    });

    it("not on failure, stop, re-renders or a load() of the package already there", () => {
      expect(shouldReloadLineup({ phase: "downloading" }, { phase: "failed" })).toBe(false);
      expect(shouldReloadLineup({ phase: "downloading" }, { phase: "stopped" })).toBe(false);
      expect(shouldReloadLineup({ phase: "done" }, { phase: "done" })).toBe(false);
      expect(shouldReloadLineup({ phase: "loading" }, { phase: "done" })).toBe(false);
    });

    it("drives a subscription: lineup load() exactly once per finished download, none on error or stop", async () => {
      const store = await setup();
      const loadLineup = jest.fn<void, [string | null]>();
      const unsubscribe = store.subscribe((state, previous) => {
        if (shouldReloadLineup(previous, state)) loadLineup(state.eventId);
      });

      await failAfter(store, "stops");
      expect(store.getState().phase).toBe("failed");
      expect(loadLineup).not.toHaveBeenCalled();

      const stopped = store.getState().start();
      reportUntil("stops");
      store.getState().stop();
      last().result.reject(abortError());
      await stopped;
      expect(store.getState().phase).toBe("stopped");
      expect(loadLineup).not.toHaveBeenCalled();

      // Resumed: a new run from the first step, this time to the end.
      const resumed = store.getState().start();
      await flush(); // the new run waits for the stopped one to end
      await succeed();
      await resumed;
      expect(store.getState().phase).toBe("done");
      expect(loadLineup).toHaveBeenCalledTimes(1);
      expect(loadLineup).toHaveBeenCalledWith(EVENT);

      // Reading the saved package again (loading → done) and later sets do not reload.
      loadPackageInfo.mockResolvedValueOnce(FRESH);
      await store.getState().load(EVENT);
      store.setState({});
      expect(loadLineup).toHaveBeenCalledTimes(1);

      // A second download is a second reload.
      const again = store.getState().start();
      await flush();
      await succeed();
      await again;
      expect(loadLineup).toHaveBeenCalledTimes(2);
      unsubscribe();
    });
  });

  describe("selectors", () => {
    const empty: DataPackData = {
      eventId: null,
      phase: "idle",
      datasets: [],
      downloadedAt: null,
      stale: false,
      saving: false,
      completedSteps: 0,
      totalSteps: 6,
      lastError: null,
      lastStop: null,
      autoStartArmed: false,
    };

    it("return zeros for an empty list", () => {
      expect(selectDoneCount(empty)).toBe(0);
      expect(selectPackagePercent(empty)).toBe(0);
      expect(selectSyncProgress(empty)).toBeNull();
      expect(selectSyncProgress({ ...empty, phase: "downloading" })).toEqual({ done: 0, total: 0 });
      expect(selectDataset("departures")(empty)).toBeUndefined();
    });

    it("count done rows for the bar „Pobieranie danych 2/4”", () => {
      const state: DataPackData = { ...empty, phase: "downloading", datasets: rowsDuring("stops") };

      expect(selectDoneCount(state)).toBe(2);
      expect(selectSyncProgress(state)).toEqual({ done: 2, total: 4 });
      expect(selectDataset("departures")(state)?.state).toBe("downloading");
    });

    it("percent: rounded completed / total, 0–100, never throws", () => {
      expect(stepsPercent({ completedSteps: 2, totalSteps: 6 })).toBe(33);
      expect(stepsPercent({ completedSteps: 5, totalSteps: 6 })).toBe(83);
      expect(stepsPercent({ completedSteps: 6, totalSteps: 6 })).toBe(100);
      expect(stepsPercent({ completedSteps: 9, totalSteps: 6 })).toBe(100);
      expect(stepsPercent({ completedSteps: -1, totalSteps: 6 })).toBe(0);
      expect(stepsPercent({ completedSteps: 1, totalSteps: 0 })).toBe(0);
      expect(stepsPercent({ completedSteps: Number.NaN, totalSteps: 6 })).toBe(0);
      expect(selectPackagePercent({ completedSteps: 3, totalSteps: Number.POSITIVE_INFINITY })).toBe(0);
    });
  });
});
