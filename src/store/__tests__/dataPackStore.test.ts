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
  selectSyncProgress,
  shouldAutoStartAfterLoad,
} from "../dataPackStore";
import { type Deferred, deferred } from "../testing/deferred";

const EVENT = "event-1";
const OLD = "2027-06-28T19:12:00+02:00";
const SAVED = "2027-06-30T14:02:00+02:00";
const E02A: PackageInfo = { downloadedAt: OLD, stale: true };
const NEVER: PackageInfo = { downloadedAt: null, stale: false };
const FRESH: PackageInfo = { downloadedAt: SAVED, stale: false };

const networkError = (): Error => {
  const error = new Error("dropped");
  error.name = "NetworkError";
  return error;
};

/** Lets pending promise callbacks run. */
const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

const states = (state: Pick<DataPackData, "datasets">): string =>
  state.datasets.map((entry) => `${entry.kind}:${entry.state}`).join(" ");

const progressOf = (step: PackageStep): PackageProgress => ({
  step,
  completed: PACKAGE_STEPS.indexOf(step) + 1,
  total: PACKAGE_STEPS.length,
});

describe("dataPackStore", () => {
  let loadPackageInfo: jest.Mock<Promise<PackageInfo>, [string]>;
  let download: Deferred<void>;
  let onProgress: (progress: PackageProgress) => void;
  let downloadPackage: jest.Mock<Promise<void>, [string, (progress: PackageProgress) => void]>;
  let deps: DataPackStoreDeps;

  const setup = async (info: PackageInfo = E02A) => {
    loadPackageInfo.mockResolvedValueOnce(info);
    const store = createDataPackStore(deps);
    await store.getState().load(EVENT);
    return store;
  };

  /** Reports every step up to and including `step`. */
  const reportUntil = (step: PackageStep) => {
    for (const each of PACKAGE_STEPS.slice(0, PACKAGE_STEPS.indexOf(step) + 1)) onProgress(progressOf(each));
  };

  /** Ends the download and the read of the saved date. */
  const succeed = async (saved: PackageInfo = FRESH) => {
    reportUntil("saving");
    loadPackageInfo.mockResolvedValueOnce(saved);
    download.resolve();
    await flush();
  };

  /** Starts and fails during the step after `lastReported` (null = during "event"). */
  const failAfter = async (store: Awaited<ReturnType<typeof setup>>, lastReported: PackageStep | null) => {
    const result = store.getState().start();
    if (lastReported !== null) reportUntil(lastReported);
    download.reject(networkError());
    await result;
  };

  beforeEach(() => {
    loadPackageInfo = jest.fn<Promise<PackageInfo>, [string]>();
    downloadPackage = jest.fn((_eventId: string, listener: (progress: PackageProgress) => void) => {
      download = deferred<void>();
      onProgress = listener;
      return download.promise;
    });
    deps = { loadPackageInfo, downloadPackage };
  });

  describe("contract", () => {
    it("takes EventPackageDownloader.download without an adapter", () => {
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
      expect(never.getState().phase).toBe("idle");

      const stale = await setup(E02A);
      expect(states(stale.getState())).toBe("lineup:stale stops:stale departures:stale weather:stale");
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

      expect(downloadPackage).toHaveBeenCalledWith(EVENT, expect.any(Function));
      expect(store.getState()).toMatchObject({ phase: "downloading", saving: false, lastError: null });
      expect(states(store.getState())).toBe("lineup:downloading stops:waiting departures:waiting weather:waiting");
    });

    it("moves the rows after each step; departures is done after alerts", async () => {
      const store = await setup();
      void store.getState().start();
      const after: Record<string, string> = {};

      for (const step of PACKAGE_STEPS) {
        onProgress(progressOf(step));
        after[step] = `${states(store.getState())} | saving:${String(store.getState().saving)}`;
      }

      expect(after).toEqual({
        event: "lineup:done stops:downloading departures:waiting weather:waiting | saving:false",
        stops: "lineup:done stops:done departures:downloading weather:waiting | saving:false",
        departures: "lineup:done stops:done departures:downloading weather:waiting | saving:false",
        alerts: "lineup:done stops:done departures:done weather:downloading | saving:false",
        weather: "lineup:done stops:done departures:done weather:done | saving:true",
        saving: "lineup:done stops:done departures:done weather:done | saving:true",
      });
      // Still downloading until the promise resolves.
      expect(store.getState().phase).toBe("downloading");
      expect(selectSyncProgress(store.getState())).toEqual({ done: 4, total: 4 });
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
        download.resolve();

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
      expect(states(store.getState())).toBe("lineup:downloading stops:waiting departures:waiting weather:waiting");
    });
  });

  describe("failure", () => {
    // Last step reported before the failure → the row that was in progress.
    const cases: readonly (readonly [PackageStep | null, DatasetKind | null])[] = [
      [null, "lineup"],
      ["event", "stops"],
      ["stops", "departures"],
      ["departures", "departures"],
      ["alerts", "weather"],
      ["weather", null],
    ];

    it.each(cases)("after %s puts every row back, failedRow %s", async (lastReported, failedRow) => {
      const store = await setup();
      const before = states(store.getState());

      await failAfter(store, lastReported);

      expect(states(store.getState())).toBe(before);
      expect(store.getState()).toMatchObject({
        phase: "failed",
        saving: false,
        downloadedAt: OLD,
        stale: true,
        lastError: { kind: "network", failedRow },
      });
    });

    it("tells a network error from any other", async () => {
      const store = await setup();
      const typeError = store.getState().start();
      download.reject(new TypeError("Network request failed"));
      await typeError;
      expect(store.getState().lastError).toEqual({ kind: "network", failedRow: "lineup" });

      const other = store.getState().retry();
      onProgress(progressOf("event"));
      download.reject(new Error("bad json"));
      await other;
      expect(store.getState().lastError).toEqual({ kind: "unknown", failedRow: "stops" });
    });

    it("never-downloaded rows go back to missing", async () => {
      const store = await setup(NEVER);

      await failAfter(store, "stops");

      expect(states(store.getState())).toBe("lineup:missing stops:missing departures:missing weather:missing");
    });

    it("retry() starts from scratch", async () => {
      const store = await setup();
      await failAfter(store, "alerts");

      void store.getState().retry();

      expect(downloadPackage).toHaveBeenCalledTimes(2);
      expect(store.getState()).toMatchObject({ phase: "downloading", lastError: null });
      expect(states(store.getState())).toBe("lineup:downloading stops:waiting departures:waiting weather:waiting");
      await succeed();
      expect(store.getState().phase).toBe("done");
    });

    it("a merging load() after a failure keeps phase failed and the error", async () => {
      const store = await setup();
      await failAfter(store, "stops");
      const reload = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(reload.promise);

      const loading = store.getState().load(EVENT);
      expect(store.getState()).toMatchObject({ phase: "loading", lastError: { kind: "network", failedRow: "departures" } });
      expect(states(store.getState())).toBe("lineup:stale stops:stale departures:stale weather:stale");
      reload.resolve(E02A);
      await loading;

      expect(store.getState()).toMatchObject({ phase: "failed", lastError: { kind: "network", failedRow: "departures" } });
    });

    it("a load() error after a failure keeps phase failed and shows loadFailed", async () => {
      const store = await setup();
      await failAfter(store, null);
      loadPackageInfo.mockRejectedValueOnce(new Error("db"));

      await store.getState().load(EVENT);

      expect(store.getState()).toMatchObject({ phase: "failed", lastError: { kind: "loadFailed" } });
    });
  });

  describe("reset", () => {
    it("during a download drops late progress and the result", async () => {
      const store = await setup();
      const result = store.getState().start();
      onProgress(progressOf("event"));

      store.getState().reset();
      onProgress(progressOf("stops"));
      download.resolve();

      await expect(result).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ eventId: null, phase: "idle", datasets: [], saving: false });
      expect(loadPackageInfo).toHaveBeenCalledTimes(1);
    });

    it("during a download drops a late failure", async () => {
      const store = await setup();
      const result = store.getState().start();

      store.getState().reset();
      download.reject(networkError());

      await expect(result).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ phase: "idle", lastError: null });
    });

    it("while the saved date is read drops it", async () => {
      const store = await setup();
      const result = store.getState().start();
      reportUntil("saving");
      const saved = deferred<PackageInfo>();
      loadPackageInfo.mockReturnValueOnce(saved.promise);
      download.resolve();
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

    it("lets a new download start right away", async () => {
      const store = await setup();
      void store.getState().start();
      store.getState().reset();
      loadPackageInfo.mockResolvedValueOnce(E02A);
      await store.getState().load(EVENT);

      void store.getState().start();

      expect(downloadPackage).toHaveBeenCalledTimes(2);
      expect(store.getState().phase).toBe("downloading");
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
      download.reject(networkError());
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

  describe("selectors", () => {
    const empty: DataPackData = {
      eventId: null,
      phase: "idle",
      datasets: [],
      downloadedAt: null,
      stale: false,
      saving: false,
      lastError: null,
      autoStartArmed: false,
    };

    it("return zeros for an empty list", () => {
      expect(selectDoneCount(empty)).toBe(0);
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
  });
});
