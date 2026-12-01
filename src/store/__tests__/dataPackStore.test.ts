import {
  createDataPackStore,
  type DataPackData,
  type DataPackStoreDeps,
  type DatasetInfo,
  type DatasetKind,
  type DownloadDatasetOptions,
  selectDataset,
  selectDoneBytes,
  selectDoneCount,
  selectRemainingBytes,
  selectSyncProgress,
  selectTotalBytes,
  shouldAutoStartAfterLoad,
} from "../dataPackStore";
import { type Deferred, deferred } from "../testing/deferred";

const NOW = "2027-06-30T12:00:00.000Z";
const EVENT = "event-1";

const info = (kind: DatasetKind, sizeBytes: number, overrides: Partial<DatasetInfo> = {}): DatasetInfo => ({
  kind,
  sizeBytes,
  downloadedAt: null,
  validTo: null,
  stale: false,
  ...overrides,
});

/** E02a, in bytes ×1000 to keep numbers small. */
const e02a = (): DatasetInfo[] => [
  info("lineup", 300, { downloadedAt: "2027-06-28T19:12:00+02:00", stale: true }),
  info("map", 18_000),
  info("stops", 200),
  info("departures", 1_100),
  info("weather", 100),
];

interface Call {
  readonly kind: DatasetKind;
  readonly options: DownloadDatasetOptions;
  readonly result: Deferred<{ readonly downloadedAt: string }>;
}

const abortError = (): Error => {
  const error = new Error("aborted");
  error.name = "AbortError";
  return error;
};

const networkError = (): Error => {
  const error = new Error("dropped");
  error.name = "NetworkError";
  return error;
};

/** Lets pending promise callbacks run (fake timers do not touch microtasks). */
const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

describe("dataPackStore", () => {
  let calls: Call[];
  /** false = the download "already saved the file" and resolves even after abort (race). */
  let rejectOnAbort: boolean;
  let loadDatasets: jest.Mock<Promise<readonly DatasetInfo[]>, [string]>;
  let deps: DataPackStoreDeps;

  const lastCall = (): Call => {
    const call = calls[calls.length - 1];
    if (call === undefined) throw new Error("no download call");
    return call;
  };

  const rowStates = (state: DataPackData) =>
    Object.fromEntries(state.datasets.map((entry) => [entry.info.kind, entry.state]));

  const setup = async (infos: readonly DatasetInfo[] = e02a()) => {
    loadDatasets.mockResolvedValueOnce(infos);
    const store = createDataPackStore(deps);
    await store.getState().load(EVENT);
    return store;
  };

  /** Finishes the current download and waits until the next one starts. */
  const finishCurrent = async (downloadedAt = NOW) => {
    lastCall().result.resolve({ downloadedAt });
    await flush();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(NOW));
    calls = [];
    rejectOnAbort = true;
    loadDatasets = jest.fn<Promise<readonly DatasetInfo[]>, [string]>();
    deps = {
      loadDatasets,
      downloadDataset: (_eventId, kind, options) => {
        const result = deferred<{ readonly downloadedAt: string }>();
        // Like the real download: abort rejects with AbortError.
        options.signal.addEventListener("abort", () => {
          if (rejectOnAbort) result.reject(abortError());
        });
        calls.push({ kind, options, result });
        return result.promise;
      },
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("load", () => {
    it("maps rows to missing / stale / done in display order", async () => {
      const store = await setup([
        info("weather", 100, { downloadedAt: NOW }),
        info("lineup", 300, { downloadedAt: NOW, stale: true }),
        info("map", 18_000),
      ]);

      expect(loadDatasets).toHaveBeenCalledWith(EVENT);
      expect(store.getState().phase).toBe("idle");
      expect(store.getState().datasets.map((entry) => entry.info.kind)).toEqual(["lineup", "map", "weather"]);
      expect(rowStates(store.getState())).toEqual({ lineup: "stale", map: "missing", weather: "done" });
      expect(selectDataset("weather")(store.getState())?.bytesDone).toBe(100);
    });

    it("sets phase done when everything is already on the phone", async () => {
      const store = await setup([info("lineup", 300, { downloadedAt: NOW })]);

      expect(store.getState().phase).toBe("done");
    });

    it("sets lastError when loading fails", async () => {
      loadDatasets.mockRejectedValueOnce(new Error("db"));
      const store = createDataPackStore(deps);

      await expect(store.getState().load(EVENT)).resolves.toBe(false);
      expect(store.getState().lastError).toEqual({ kind: "loadFailed" });
    });

    describe("same event again (merge)", () => {
      it("keeps bytesDone and phase after stop; phase is loading meanwhile", async () => {
        const store = await setup();
        void store.getState().start();
        await finishCurrent(); // weather
        lastCall().options.onBytes(150); // stops
        store.getState().stop();
        await flush();
        const reload = deferred<readonly DatasetInfo[]>();
        loadDatasets.mockReturnValueOnce(reload.promise);

        const loading = store.getState().load(EVENT);
        expect(store.getState().phase).toBe("loading");
        reload.resolve(e02a().map((d) => (d.kind === "weather" ? { ...d, downloadedAt: NOW } : d)));

        await expect(loading).resolves.toBe(true);
        expect(store.getState()).toMatchObject({ phase: "stopped", lastError: null });
        expect(selectDataset("stops")(store.getState())).toMatchObject({ state: "missing", bytesDone: 150 });
        expect(selectDataset("weather")(store.getState())?.state).toBe("done");
      });

      it("keeps the E10d banner: failed row, bytesDone, phase and lastError", async () => {
        const store = await setup([info("stops", 200, { downloadedAt: NOW }), info("map", 18_000)]);
        void store.getState().start();
        lastCall().options.onBytes(11_500);
        lastCall().result.reject(networkError());
        await flush();
        loadDatasets.mockResolvedValueOnce([info("stops", 200, { downloadedAt: NOW }), info("map", 18_000)]);

        const loading = store.getState().load(EVENT);
        expect(store.getState().lastError).toEqual({ kind: "network", failedKind: "map" });
        await loading;

        expect(store.getState()).toMatchObject({
          phase: "failed",
          lastError: { kind: "network", failedKind: "map" },
        });
        expect(selectDataset("map")(store.getState())).toMatchObject({ state: "failed", bytesDone: 11_500 });
        expect(selectRemainingBytes(store.getState())).toBe(6_500);
      });

      it("lets the database win for a dataset it has as downloaded", async () => {
        const store = await setup([info("map", 18_000)]);
        void store.getState().start();
        lastCall().options.onBytes(11_500);
        lastCall().result.reject(networkError());
        await flush();
        loadDatasets.mockResolvedValueOnce([info("map", 18_000, { downloadedAt: NOW })]);

        await store.getState().load(EVENT);

        expect(store.getState()).toMatchObject({ phase: "done", lastError: null });
        expect(selectDataset("map")(store.getState())).toMatchObject({ state: "done", bytesDone: 18_000 });
      });

      it("keeps partial bytes of a dataset still stale in the database", async () => {
        const store = await setup([info("lineup", 300, { downloadedAt: NOW, stale: true })]);
        void store.getState().start();
        lastCall().options.onBytes(100);
        store.getState().stop();
        await flush();
        loadDatasets.mockResolvedValueOnce([info("lineup", 300, { downloadedAt: NOW, stale: true })]);

        await store.getState().load(EVENT);

        expect(selectDataset("lineup")(store.getState())).toMatchObject({ state: "stale", bytesDone: 100 });
      });

      it("a failed reload keeps the phase and the rows, and reports loadFailed", async () => {
        const store = await setup([info("map", 18_000)]);
        void store.getState().start();
        store.getState().stop();
        await flush();
        loadDatasets.mockRejectedValueOnce(new Error("db"));

        await expect(store.getState().load(EVENT)).resolves.toBe(false);

        expect(store.getState()).toMatchObject({ phase: "stopped", lastError: { kind: "loadFailed" } });
        expect(store.getState().datasets).toHaveLength(1);
      });
    });

    it("starts over for another event", async () => {
      const store = await setup([info("map", 18_000)]);
      void store.getState().start();
      lastCall().options.onBytes(11_500);
      lastCall().result.reject(networkError());
      await flush();
      loadDatasets.mockResolvedValueOnce([info("map", 18_000)]);

      await store.getState().load("event-2");

      expect(store.getState()).toMatchObject({ eventId: "event-2", phase: "idle", lastError: null });
      expect(selectDataset("map")(store.getState())).toMatchObject({ state: "missing", bytesDone: 0 });
    });

    it("ignores a late load after reset", async () => {
      const pending = deferred<readonly DatasetInfo[]>();
      loadDatasets.mockReturnValueOnce(pending.promise);
      const store = createDataPackStore(deps);
      const loading = store.getState().load(EVENT);

      store.getState().reset();
      pending.resolve(e02a());

      await expect(loading).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ eventId: null, phase: "idle", datasets: [] });
    });

    it("ignores an older load overtaken by a newer one", async () => {
      const older = deferred<readonly DatasetInfo[]>();
      loadDatasets.mockReturnValueOnce(older.promise).mockResolvedValueOnce([info("map", 18_000)]);
      const store = createDataPackStore(deps);
      const first = store.getState().load(EVENT);
      await store.getState().load(EVENT);

      older.resolve(e02a());

      await expect(first).resolves.toBe(false);
      expect(store.getState().datasets).toHaveLength(1);
    });
  });

  describe("start", () => {
    it("downloads smallest first, one at a time, without reordering rows", async () => {
      const store = await setup();
      const run = store.getState().start();

      expect(store.getState().phase).toBe("downloading");
      expect(calls.map((call) => call.kind)).toEqual(["weather"]);
      expect(rowStates(store.getState())).toEqual({
        lineup: "waiting",
        map: "waiting",
        stops: "waiting",
        departures: "waiting",
        weather: "downloading",
      });

      await finishCurrent();
      expect(selectDataset("weather")(store.getState())).toMatchObject({
        state: "done",
        info: { downloadedAt: NOW, stale: false },
      });
      await finishCurrent();
      await finishCurrent();
      await finishCurrent();
      await finishCurrent();

      await expect(run).resolves.toBe(true);
      expect(calls.map((call) => call.kind)).toEqual(["weather", "stops", "lineup", "departures", "map"]);
      expect(store.getState().datasets.map((entry) => entry.info.kind)).toEqual([
        "lineup",
        "map",
        "stops",
        "departures",
        "weather",
      ]);
      expect(store.getState().phase).toBe("done");
      expect(selectDoneCount(store.getState())).toBe(5);
    });

    it("skips datasets that are already done", async () => {
      const store = await setup([info("lineup", 300, { downloadedAt: NOW }), info("map", 18_000)]);
      void store.getState().start();

      expect(calls.map((call) => call.kind)).toEqual(["map"]);
      expect(selectDataset("lineup")(store.getState())?.state).toBe("done");
    });

    it("records startedAtMs and startedAtBytes, starting from 0 bytes", async () => {
      const store = await setup();
      void store.getState().start();

      expect(lastCall().options.resumeFromBytes).toBe(0);
      expect(selectDataset("weather")(store.getState())).toMatchObject({
        startedAtMs: Date.parse(NOW),
        startedAtBytes: 0,
      });
      expect(selectDataset("map")(store.getState())).toMatchObject({ state: "waiting", startedAtBytes: null });
    });

    it("is a no-op while downloading", async () => {
      const store = await setup();
      void store.getState().start();

      await expect(store.getState().start()).resolves.toBe(false);
      await expect(store.getState().retry()).resolves.toBe(false);
      expect(calls).toHaveLength(1);
    });

    it("fails with notLoaded before load", async () => {
      const store = createDataPackStore(deps);

      await expect(store.getState().start()).resolves.toBe(false);
      expect(store.getState().lastError).toEqual({ kind: "notLoaded" });
    });
  });

  describe("stop", () => {
    it("changes the state synchronously, before the abort", async () => {
      const store = await setup();
      void store.getState().start();
      await finishCurrent(); // weather
      const current = lastCall(); // stops
      let abortedWhenStopped: boolean | null = null;
      const unsubscribe = store.subscribe((state) => {
        if (state.phase === "stopped") abortedWhenStopped = current.options.signal.aborted;
      });

      store.getState().stop();
      unsubscribe();

      expect(abortedWhenStopped).toBe(false);
      expect(current.options.signal.aborted).toBe(true);
      expect(store.getState().phase).toBe("stopped");
      expect(rowStates(store.getState())).toEqual({
        lineup: "stale",
        map: "missing",
        stops: "missing",
        departures: "missing",
        weather: "done",
      });
    });

    it("keeps bytesDone of the interrupted dataset and does not start the next one", async () => {
      const store = await setup([info("map", 18_000)]);
      const run = store.getState().start();
      lastCall().options.onBytes(11_500);

      store.getState().stop();
      await flush();

      await expect(run).resolves.toBe(false);
      expect(selectDataset("map")(store.getState())).toMatchObject({
        state: "missing",
        bytesDone: 11_500,
        startedAtMs: null,
      });
      expect(calls).toHaveLength(1);
      expect(store.getState().phase).toBe("stopped");
    });

    it("marks a dataset done when it finished despite the abort (race)", async () => {
      rejectOnAbort = false;
      const store = await setup();
      void store.getState().start();
      const current = lastCall();

      store.getState().stop();
      current.result.resolve({ downloadedAt: NOW });
      await flush();

      expect(selectDataset("weather")(store.getState())).toMatchObject({
        state: "done",
        info: { downloadedAt: NOW },
      });
      expect(store.getState().phase).toBe("stopped");
      expect(calls).toHaveLength(1);
    });

    it("does nothing when not downloading", async () => {
      const store = await setup();
      const before = store.getState();

      store.getState().stop();

      expect(store.getState()).toBe(before);
    });
  });

  describe("failure and retry", () => {
    it("marks the row failed, keeps bytesDone and stops the queue", async () => {
      const store = await setup();
      const run = store.getState().start();
      await finishCurrent(); // weather
      await finishCurrent(); // stops
      await finishCurrent(); // lineup
      await finishCurrent(); // departures
      lastCall().options.onBytes(11_500); // map

      lastCall().result.reject(networkError());

      await expect(run).resolves.toBe(false);
      expect(store.getState().phase).toBe("failed");
      expect(store.getState().lastError).toEqual({ kind: "network", failedKind: "map" });
      expect(selectDataset("map")(store.getState())).toMatchObject({ state: "failed", bytesDone: 11_500 });
      expect(selectRemainingBytes(store.getState())).toBe(6_500);
    });

    it("does not start later datasets after a failure", async () => {
      const store = await setup();
      const run = store.getState().start();

      lastCall().result.reject(new Error("checksum"));

      await expect(run).resolves.toBe(false);
      expect(calls).toHaveLength(1);
      expect(store.getState().lastError).toEqual({ kind: "unknown", failedKind: "weather" });
      expect(rowStates(store.getState())).toEqual({
        lineup: "stale",
        map: "missing",
        stops: "missing",
        departures: "missing",
        weather: "failed",
      });
    });

    it("retry resumes from bytesDone and finishes", async () => {
      const store = await setup([info("stops", 200, { downloadedAt: NOW }), info("map", 18_000)]);
      void store.getState().start();
      lastCall().options.onBytes(11_500);
      lastCall().result.reject(networkError());
      await flush();

      const retry = store.getState().retry();

      expect(store.getState()).toMatchObject({ phase: "downloading", lastError: null });
      expect(lastCall()).toMatchObject({ kind: "map", options: { resumeFromBytes: 11_500 } });
      await finishCurrent();
      await expect(retry).resolves.toBe(true);
      expect(store.getState().phase).toBe("done");
      expect(selectDataset("map")(store.getState())).toMatchObject({ state: "done", bytesDone: 18_000 });
    });

    it("retry after stop resumes the interrupted dataset", async () => {
      const store = await setup([info("map", 18_000)]);
      void store.getState().start();
      lastCall().options.onBytes(4_000);
      store.getState().stop();
      expect(selectDataset("map")(store.getState())?.startedAtBytes).toBeNull();
      await flush();

      void store.getState().retry();
      await flush();

      expect(calls).toHaveLength(2);
      expect(lastCall().options.resumeFromBytes).toBe(4_000);
      expect(selectDataset("map")(store.getState())).toMatchObject({
        state: "downloading",
        bytesDone: 4_000,
        startedAtBytes: 4_000,
      });
    });

    it("start after stop resumes too", async () => {
      const store = await setup([info("map", 18_000)]);
      void store.getState().start();
      lastCall().options.onBytes(4_000);
      store.getState().stop();
      await flush();

      void store.getState().start();
      await flush();

      expect(lastCall().options.resumeFromBytes).toBe(4_000);
    });
  });

  describe("no parallel downloads", () => {
    it("stop then retry at once: the next download waits until the aborted one ends", async () => {
      rejectOnAbort = false;
      const store = await setup([info("map", 18_000)]);
      void store.getState().start();
      const first = lastCall();
      first.options.onBytes(4_000);
      store.getState().stop();

      const retry = store.getState().retry();
      await flush();

      // UI switches at once, the network waits.
      expect(store.getState().phase).toBe("downloading");
      expect(selectDataset("map")(store.getState())?.state).toBe("waiting");
      expect(calls).toHaveLength(1);

      first.result.reject(abortError());
      await flush();

      expect(calls).toHaveLength(2);
      expect(lastCall().options.resumeFromBytes).toBe(4_000);
      await finishCurrent();
      await expect(retry).resolves.toBe(true);
    });

    it("skips a dataset the aborted download finished after all", async () => {
      rejectOnAbort = false;
      const store = await setup([info("stops", 200), info("map", 18_000)]);
      void store.getState().start();
      const first = lastCall(); // stops
      store.getState().stop();
      void store.getState().retry();

      first.result.resolve({ downloadedAt: NOW });
      await flush();

      expect(calls.map((call) => call.kind)).toEqual(["stops", "map"]);
      expect(selectDataset("stops")(store.getState())?.state).toBe("done");
    });

    it("ends without downloading when stopped while waiting", async () => {
      rejectOnAbort = false;
      const store = await setup([info("map", 18_000)]);
      void store.getState().start();
      const first = lastCall();
      store.getState().stop();
      const retry = store.getState().retry();
      store.getState().stop();

      first.result.reject(abortError());
      await flush();

      await expect(retry).resolves.toBe(false);
      expect(calls).toHaveLength(1);
      expect(store.getState().phase).toBe("stopped");
      expect(selectDataset("map")(store.getState())?.state).toBe("missing");
    });

    it("reset, load, start: waits for the aborted download and ignores its late result", async () => {
      rejectOnAbort = false;
      const store = await setup([info("map", 18_000)]);
      void store.getState().start();
      const first = lastCall();
      store.getState().reset();
      loadDatasets.mockResolvedValueOnce([info("map", 18_000)]);
      await store.getState().load(EVENT);

      void store.getState().start();
      await flush();
      expect(calls).toHaveLength(1);

      first.result.resolve({ downloadedAt: NOW });
      await flush();

      expect(calls).toHaveLength(2);
      expect(selectDataset("map")(store.getState())).toMatchObject({
        state: "downloading",
        info: { downloadedAt: null },
      });
    });

    it("ends without downloading when reset while waiting", async () => {
      rejectOnAbort = false;
      const store = await setup([info("map", 18_000)]);
      void store.getState().start();
      const first = lastCall();
      store.getState().stop();
      const retry = store.getState().retry();
      store.getState().reset();

      first.result.reject(abortError());
      await flush();

      await expect(retry).resolves.toBe(false);
      expect(calls).toHaveLength(1);
      expect(store.getState().datasets).toEqual([]);
    });
  });

  describe("reset", () => {
    it("aborts the download and drops late onBytes and results", async () => {
      const store = await setup([info("map", 18_000)]);
      const run = store.getState().start();
      const current = lastCall();

      store.getState().reset();
      current.options.onBytes(9_000);
      jest.advanceTimersByTime(1_000);
      await flush();

      expect(current.options.signal.aborted).toBe(true);
      await expect(run).resolves.toBe(false);
      expect(store.getState()).toMatchObject({ eventId: null, phase: "idle", datasets: [], lastError: null });
    });

    it("drops a late successful result", async () => {
      const store = await setup([info("map", 18_000)]);
      rejectOnAbort = false;
      void store.getState().start();
      const current = lastCall();

      store.getState().reset();
      current.result.resolve({ downloadedAt: NOW });
      await flush();

      expect(store.getState().datasets).toEqual([]);
      expect(store.getState().phase).toBe("idle");
    });
  });

  describe("onBytes throttle", () => {
    const bytesOf = (store: Awaited<ReturnType<typeof setup>>) => selectDataset("map")(store.getState())?.bytesDone;

    it("updates at most every 250 ms for small steps, with a trailing update", async () => {
      const store = await setup([info("map", 100_000)]);
      void store.getState().start();
      const { onBytes } = lastCall().options;

      onBytes(100); // < 1 %, too soon
      onBytes(200);
      expect(bytesOf(store)).toBe(0);

      jest.advanceTimersByTime(249);
      expect(bytesOf(store)).toBe(0);
      jest.advanceTimersByTime(1);
      expect(bytesOf(store)).toBe(200);

      onBytes(300);
      expect(bytesOf(store)).toBe(200);
      jest.advanceTimersByTime(250);
      expect(bytesOf(store)).toBe(300);
    });

    it("updates at once when progress jumps by at least 1 %", async () => {
      const store = await setup([info("map", 100_000)]);
      void store.getState().start();

      lastCall().options.onBytes(1_000);

      expect(bytesOf(store)).toBe(1_000);
    });

    it("counts the state updates of a burst", async () => {
      const store = await setup([info("map", 100_000)]);
      void store.getState().start();
      const { onBytes } = lastCall().options;
      const listener = jest.fn();
      const unsubscribe = store.subscribe(listener);

      for (let bytes = 1; bytes <= 500; bytes += 1) onBytes(bytes);
      jest.advanceTimersByTime(250);
      unsubscribe();

      expect(listener).toHaveBeenCalledTimes(1);
      expect(bytesOf(store)).toBe(500);
    });

    it("drops a pending trailing update after stop", async () => {
      const store = await setup([info("map", 100_000)]);
      void store.getState().start();
      lastCall().options.onBytes(100);

      store.getState().stop();
      const afterStop = store.getState();
      jest.advanceTimersByTime(250);

      expect(store.getState()).toBe(afterStop);
      expect(bytesOf(store)).toBe(100);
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
      expect(calls).toHaveLength(1);
      await expect(store.getState().startIfArmed()).resolves.toBe(false);
      expect(calls).toHaveLength(1);
    });

    it("startIfArmed does nothing when not armed", async () => {
      const store = await setup();

      await expect(store.getState().startIfArmed()).resolves.toBe(false);

      expect(store.getState().phase).toBe("idle");
      expect(calls).toHaveLength(0);
    });

    it("start and retry disarm", async () => {
      const store = await setup([info("map", 18_000)]);
      store.getState().armAutoStart();
      void store.getState().start();
      expect(store.getState().autoStartArmed).toBe(false);

      lastCall().result.reject(networkError());
      await flush();
      store.getState().armAutoStart();
      void store.getState().retry();

      expect(store.getState().autoStartArmed).toBe(false);
    });

    it("stop disarms, also when nothing is downloading", async () => {
      const store = await setup();
      store.getState().armAutoStart();

      store.getState().stop();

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
      loadDatasets.mockResolvedValueOnce(e02a());
      await store.getState().load(EVENT);
      expect(store.getState().autoStartArmed).toBe(true);

      loadDatasets.mockResolvedValueOnce(e02a());
      await store.getState().load("event-2");
      expect(store.getState().autoStartArmed).toBe(false);
    });
  });

  describe("auto-start and load()", () => {
    const loadingStore = async () => {
      const store = await setup();
      store.getState().armAutoStart();
      const reload = deferred<readonly DatasetInfo[]>();
      loadDatasets.mockReturnValueOnce(reload.promise);
      const loading = store.getState().load(EVENT);
      return { store, reload, loading };
    };

    it("startIfArmed during load() is rejected and keeps it armed", async () => {
      const { store, reload, loading } = await loadingStore();

      await expect(store.getState().startIfArmed()).resolves.toBe(false);

      expect(store.getState()).toMatchObject({ phase: "loading", autoStartArmed: true });
      expect(calls).toHaveLength(0);
      reload.resolve(e02a());
      await loading;
    });

    it("start() during load() is rejected and does not disarm", async () => {
      const { store, reload, loading } = await loadingStore();

      await expect(store.getState().start()).resolves.toBe(false);

      expect(store.getState().autoStartArmed).toBe(true);
      reload.resolve(e02a());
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
      reload.resolve(e02a());
      await loading;

      void store.getState().startIfArmed();

      expect(store.getState()).toMatchObject({ phase: "downloading", autoStartArmed: false });
      expect(calls).toHaveLength(1);
    });
  });

  describe("shouldAutoStartAfterLoad", () => {
    const loading = { phase: "loading" as const };
    const armedIdle = { phase: "idle" as const, autoStartArmed: true };

    it("is true when a load ends, armed and online", () => {
      expect(shouldAutoStartAfterLoad(loading, armedIdle, true)).toBe(true);
      expect(shouldAutoStartAfterLoad(loading, { phase: "stopped", autoStartArmed: true }, true)).toBe(true);
    });

    it("is false while still loading or when the phase did not come from loading", () => {
      expect(shouldAutoStartAfterLoad(loading, { phase: "loading", autoStartArmed: true }, true)).toBe(false);
      expect(shouldAutoStartAfterLoad({ phase: "idle" }, armedIdle, true)).toBe(false);
      expect(shouldAutoStartAfterLoad({ phase: "stopped" }, armedIdle, true)).toBe(false);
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
      const reload = deferred<readonly DatasetInfo[]>();
      loadDatasets.mockReturnValueOnce(reload.promise);
      const pending = store.getState().load(EVENT);
      let online: boolean | null = false;
      const unsubscribe = store.subscribe((state, previous) => {
        if (shouldAutoStartAfterLoad(previous, state, online)) void store.getState().startIfArmed();
      });

      online = true; // onOnline's startIfArmed() would be rejected now (loading)
      reload.resolve(e02a());
      await pending;
      unsubscribe();

      expect(store.getState()).toMatchObject({ phase: "downloading", autoStartArmed: false });
      expect(calls).toHaveLength(1);
    });
  });

  describe("selectors", () => {
    const empty: DataPackData = { eventId: null, phase: "idle", datasets: [], lastError: null, autoStartArmed: false };

    it("return zeros for an empty list", () => {
      expect(selectDoneCount(empty)).toBe(0);
      expect(selectTotalBytes(empty)).toBe(0);
      expect(selectDoneBytes(empty)).toBe(0);
      expect(selectRemainingBytes(empty)).toBe(0);
      expect(selectSyncProgress(empty)).toBeNull();
      expect(selectSyncProgress({ ...empty, phase: "downloading" })).toEqual({ done: 0, total: 0 });
      expect(selectDataset("map")(empty)).toBeUndefined();
    });

    it("count done datasets and bytes, including partial ones", async () => {
      const store = await setup();
      void store.getState().start();
      await finishCurrent(); // weather 100
      await finishCurrent(); // stops 200
      lastCall().options.onBytes(150); // lineup, half

      const state = store.getState();
      expect(selectDoneCount(state)).toBe(2);
      expect(selectTotalBytes(state)).toBe(19_700);
      expect(selectDoneBytes(state)).toBe(450);
      expect(selectRemainingBytes(state)).toBe(19_250);
      expect(selectSyncProgress(state)).toEqual({ done: 2, total: 5 });
    });

    it("syncProgress is null when not downloading", async () => {
      const store = await setup();

      expect(selectSyncProgress(store.getState())).toBeNull();
    });
  });
});
