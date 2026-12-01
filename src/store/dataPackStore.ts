import { createStore } from "zustand/vanilla";

import type { DatasetRowState } from "@/types/components";

/** datasets.kind (CHECK in the datasets table). */
export type DatasetKind = "lineup" | "map" | "stops" | "departures" | "weather";

/** Display order of the S02 list – never changes, also while downloading. */
export const DATASET_KINDS: readonly DatasetKind[] = ["lineup", "map", "stops", "departures", "weather"];

/** One row of the datasets table, as the store needs it. */
export interface DatasetInfo {
  readonly kind: DatasetKind;
  readonly sizeBytes: number;
  /** null = never downloaded. */
  readonly downloadedAt: string | null;
  readonly validTo: string | null;
  /** A newer version is published (S02 „Stare”). */
  readonly stale: boolean;
}

export interface DownloadDatasetOptions {
  readonly signal: AbortSignal;
  /** Bytes already on the phone from an earlier attempt (0 = from scratch). */
  readonly resumeFromBytes: number;
  /** Bytes of the dataset on the phone so far (including resumeFromBytes). May fire very often. */
  readonly onBytes: (bytesDone: number) => void;
}

export interface DataPackStoreDeps {
  // TODO(#32): datasets repository – no contract in src/domain yet.
  readonly loadDatasets: (eventId: string) => Promise<readonly DatasetInfo[]>;
  /**
   * Downloads, verifies and saves one dataset (expo-file-system resumable download).
   * Throws on failure; on abort throws an error with name "AbortError".
   * TODO(#32): no contract in src/domain yet.
   */
  readonly downloadDataset: (
    eventId: string,
    kind: DatasetKind,
    options: DownloadDatasetOptions,
  ) => Promise<{ readonly downloadedAt: string }>;
}

export type DataPackPhase = "idle" | "loading" | "downloading" | "stopped" | "failed" | "done";

export type DataPackError =
  /** Connection dropped while downloading (E10d). */
  | { readonly kind: "network"; readonly failedKind: DatasetKind }
  | { readonly kind: "unknown"; readonly failedKind: DatasetKind }
  | { readonly kind: "loadFailed" }
  | { readonly kind: "notLoaded" };

export interface DatasetEntry {
  readonly info: DatasetInfo;
  readonly state: DatasetRowState;
  /** Bytes on the phone – kept after stop / failure, so retry() can resume. */
  readonly bytesDone: number;
  /** Date.now() when the current attempt started – for the „ok. 20 s” estimate. */
  readonly startedAtMs: number | null;
  /** bytesDone when the current attempt started (resume point); null outside "downloading". */
  readonly startedAtBytes: number | null;
}

export interface DataPackData {
  readonly eventId: string | null;
  readonly phase: DataPackPhase;
  /** Always in DATASET_KINDS order. */
  readonly datasets: readonly DatasetEntry[];
  readonly lastError: DataPackError | null;
  /** S02 offline: „Pobierz samo, gdy wróci zasięg” – start() runs when the network is back. */
  readonly autoStartArmed: boolean;
}

export interface DataPackState extends DataPackData {
  /**
   * Reading the same event again merges: the database wins for downloaded datasets,
   * the rest keep bytesDone, "failed", phase "stopped" / "failed" and the download error.
   */
  load(eventId: string): Promise<boolean>;
  /**
   * Downloads every dataset that is not "done", one by one, smallest first.
   * An interrupted / failed dataset resumes from bytesDone.
   */
  start(): Promise<boolean>;
  /** Optimistic: the state changes at once, the download is aborted after. */
  stop(): void;
  /** Same as start() – the „Ponów” button. */
  retry(): Promise<boolean>;
  /** Download on its own once the network is back (called from connectionStore.onOnline). */
  armAutoStart(): void;
  disarmAutoStart(): void;
  /** Armed: disarms and calls start(); otherwise does nothing and returns false. */
  startIfArmed(): Promise<boolean>;
  clearError(): void;
  /** Back to the initial state; aborts the download, late callbacks are dropped. */
  reset(): void;
}

export type DataPackStore = ReturnType<typeof createDataPackStore>;

/** onBytes throttle: at most one state update per interval, unless progress jumps by MIN_STEP. */
export const BYTES_THROTTLE_MS = 250;
export const BYTES_THROTTLE_MIN_STEP = 0.01;

const initialDataPackData = (): DataPackData => ({
  eventId: null,
  phase: "idle",
  datasets: [],
  lastError: null,
  autoStartArmed: false,
});

const stateOf = (info: DatasetInfo): DatasetRowState => {
  if (info.downloadedAt === null) return "missing";
  return info.stale ? "stale" : "done";
};

const toEntries = (infos: readonly DatasetInfo[]): readonly DatasetEntry[] =>
  DATASET_KINDS.flatMap((kind) => {
    const info = infos.find((item) => item.kind === kind);
    if (info === undefined) return [];
    const state = stateOf(info);
    return [
      { info, state, bytesDone: state === "done" ? info.sizeBytes : 0, startedAtMs: null, startedAtBytes: null },
    ];
  });

const isDownloadError = (error: DataPackError | null): boolean =>
  error !== null && (error.kind === "network" || error.kind === "unknown");

/**
 * Fresh rows from the database merged with the rows in RAM (same event).
 * A dataset the database has as downloaded wins; the others keep the partial
 * bytes and the "failed" mark, so retry() resumes and E10d stays on screen.
 */
const mergeEntries = (fresh: readonly DatasetEntry[], current: readonly DatasetEntry[]): readonly DatasetEntry[] =>
  fresh.map((entry) => {
    if (entry.state === "done") return entry;
    const old = current.find((item) => item.info.kind === entry.info.kind);
    if (old === undefined) return entry;
    return {
      ...entry,
      state: old.state === "failed" ? "failed" : entry.state,
      bytesDone: Math.min(old.bytesDone, entry.info.sizeBytes),
    };
  });

const withEntry = (
  datasets: readonly DatasetEntry[],
  kind: DatasetKind,
  change: (entry: DatasetEntry) => DatasetEntry,
): readonly DatasetEntry[] => datasets.map((entry) => (entry.info.kind === kind ? change(entry) : entry));

// RN fetch rejects with TypeError("Network request failed").
const toDownloadError = (error: unknown, failedKind: DatasetKind): DataPackError =>
  error instanceof TypeError || (error instanceof Error && error.name === "NetworkError")
    ? { kind: "network", failedKind }
    : { kind: "unknown", failedKind };

/** Smallest first (S02); ties keep the display order. */
const downloadOrder = (datasets: readonly DatasetEntry[]): readonly DatasetKind[] =>
  datasets
    .filter((entry) => entry.state !== "done")
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.info.sizeBytes - b.entry.info.sizeBytes || a.index - b.index)
    .map(({ entry }) => entry.info.kind);

interface BytesThrottle {
  push(bytes: number): void;
  /** Latest value seen, flushed or not. */
  latest(): number;
  cancel(): void;
}

function createBytesThrottle(sizeBytes: number, initial: number, emit: (bytes: number) => void): BytesThrottle {
  let latest = initial;
  let emitted = initial;
  let emittedAtMs = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const minStep = Math.max(1, sizeBytes * BYTES_THROTTLE_MIN_STEP);

  const flush = () => {
    timer = null;
    emitted = latest;
    emittedAtMs = Date.now();
    emit(latest);
  };

  return {
    push(bytes) {
      latest = bytes;
      const waited = Date.now() - emittedAtMs;
      if (waited >= BYTES_THROTTLE_MS || Math.abs(bytes - emitted) >= minStep) {
        if (timer !== null) clearTimeout(timer);
        flush();
      } else if (timer === null) {
        // Trailing update, so the last value is not lost when onBytes goes quiet.
        timer = setTimeout(flush, BYTES_THROTTLE_MS - waited);
      }
    },
    latest: () => latest,
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

interface ActiveDownload {
  readonly kind: DatasetKind;
  readonly controller: AbortController;
  readonly throttle: BytesThrottle;
  /** Settles when downloadDataset() finishes, whatever the outcome. */
  readonly settled: Promise<void>;
}

export function createDataPackStore(deps: DataPackStoreDeps) {
  // Guards against an older load() overwriting a newer one.
  let loadToken = 0;
  // Bumped by reset(): nothing started before it may touch the new state.
  let epoch = 0;
  // Bumped by every run, stop() and reset(): callbacks of an older run are dropped.
  let runToken = 0;
  let active: ActiveDownload | null = null;
  // The download aborted by stop() / reset() until it really ends – the next run
  // waits for it, so two downloads never write the same files at once.
  let settling: Promise<void> | null = null;
  // Row states from before the run – stop() and failures put rows back to them.
  let previousStates = new Map<DatasetKind, DatasetRowState>();
  // Phase to come back to after a merging load().
  let phaseBeforeLoad: DataPackPhase = "idle";

  const restoreState = (entry: DatasetEntry): DatasetEntry =>
    entry.state === "waiting" || entry.state === "downloading"
      ? {
          ...entry,
          state: previousStates.get(entry.info.kind) ?? stateOf(entry.info),
          startedAtMs: null,
          startedAtBytes: null,
        }
      : entry;

  /** Takes the running download away from its run; returns it for abort(). */
  const detachActive = (): ActiveDownload | null => {
    const current = active;
    active = null;
    if (current === null) return null;
    current.throttle.cancel();
    settling = current.settled;
    return current;
  };

  return createStore<DataPackState>()((set, get) => {
    const run = async (): Promise<boolean> => {
      const { eventId, phase, datasets } = get();
      if (phase === "downloading" || phase === "loading") return false;
      if (eventId === null) {
        set({ lastError: { kind: "notLoaded" } });
        return false;
      }
      const queue = downloadOrder(datasets);
      const startedIn = epoch;
      const token = ++runToken;
      const isCurrent = () => startedIn === epoch && token === runToken;

      previousStates = new Map(
        datasets.map((entry) => [entry.info.kind, entry.state === "failed" ? stateOf(entry.info) : entry.state]),
      );
      // The UI switches at once, even if an aborted download still has to end.
      set((state) => ({
        phase: queue.length === 0 ? "done" : "downloading",
        lastError: null,
        // A start that really runs replaces a pending „start when online”. A rejected
        // start (loading, downloading, no event) returned above and keeps it armed.
        autoStartArmed: false,
        datasets: state.datasets.map((entry) =>
          queue.includes(entry.info.kind) ? { ...entry, state: "waiting", startedAtMs: null, startedAtBytes: null } : entry,
        ),
      }));
      if (queue.length === 0) return true;

      const pending = settling;
      if (pending !== null) {
        await pending;
        if (settling === pending) settling = null;
        if (!isCurrent()) return false;
      }

      for (const kind of queue) {
        if (!isCurrent()) return false;
        const entry = get().datasets.find((item) => item.info.kind === kind);
        // "done" here = the aborted download finished after all (race).
        if (entry === undefined || entry.state === "done") continue;
        const { sizeBytes } = entry.info;
        const resumeFromBytes = entry.bytesDone;

        const throttle = createBytesThrottle(sizeBytes, resumeFromBytes, (bytes) => {
          if (!isCurrent()) return;
          set((state) => ({
            datasets: withEntry(state.datasets, kind, (item) => ({ ...item, bytesDone: Math.min(bytes, sizeBytes) })),
          }));
        });
        const controller = new AbortController();
        set((state) => ({
          datasets: withEntry(state.datasets, kind, (item) => ({
            ...item,
            state: "downloading",
            startedAtMs: Date.now(),
            startedAtBytes: resumeFromBytes,
          })),
        }));

        try {
          const download = deps.downloadDataset(eventId, kind, {
            signal: controller.signal,
            resumeFromBytes,
            onBytes: (bytes) => throttle.push(bytes),
          });
          active = {
            kind,
            controller,
            throttle,
            settled: download.then(
              () => undefined,
              () => undefined,
            ),
          };
          const { downloadedAt } = await download;
          throttle.cancel();
          if (active?.controller === controller) active = null;
          if (startedIn !== epoch) return false;
          // Saved even if stop() came first (race): the dataset is on the phone, show it as done.
          set((state) => {
            const next = withEntry(state.datasets, kind, (item) => ({
              ...item,
              info: { ...item.info, downloadedAt, stale: false },
              state: "done",
              bytesDone: sizeBytes,
              startedAtMs: null,
              startedAtBytes: null,
            }));
            const allDone = next.every((item) => item.state === "done");
            return { datasets: next, phase: allDone ? "done" : state.phase };
          });
          if (token !== runToken) return false;
        } catch (error) {
          throttle.cancel();
          if (active?.controller === controller) active = null;
          // stop() / reset() already set the state.
          if (!isCurrent()) return false;
          const bytesDone = Math.min(throttle.latest(), sizeBytes);
          set((state) => ({
            phase: "failed",
            lastError: toDownloadError(error, kind),
            datasets: state.datasets.map((item) =>
              item.info.kind === kind
                ? { ...item, state: "failed", bytesDone, startedAtMs: null, startedAtBytes: null }
                : restoreState(item),
            ),
          }));
          return false;
        }
      }

      if (!isCurrent()) return false;
      set({ phase: "done" });
      return true;
    };

    return {
      ...initialDataPackData(),

      async load(eventId) {
        const before = get();
        if (before.phase === "downloading") return false;
        const token = ++loadToken;
        const startedIn = epoch;
        const merging = before.eventId === eventId;
        if (!merging) phaseBeforeLoad = "idle";
        else if (before.phase !== "loading") phaseBeforeLoad = before.phase;
        set({
          eventId,
          phase: "loading",
          // A download error stays (E10d banner); a load error is retried now.
          lastError: merging && isDownloadError(before.lastError) ? before.lastError : null,
          datasets: merging ? before.datasets : [],
          // The wish to download belongs to the event.
          autoStartArmed: merging && before.autoStartArmed,
        });
        try {
          const infos = await deps.loadDatasets(eventId);
          if (token !== loadToken || startedIn !== epoch) return false;
          set((state) => {
            const fresh = toEntries(infos);
            const datasets = merging ? mergeEntries(fresh, state.datasets) : fresh;
            const allDone = datasets.length > 0 && datasets.every((entry) => entry.state === "done");
            if (allDone) return { datasets, phase: "done", lastError: null };
            const keep = phaseBeforeLoad === "stopped" || phaseBeforeLoad === "failed";
            return { datasets, phase: keep ? phaseBeforeLoad : "idle" };
          });
          return true;
        } catch {
          if (token !== loadToken || startedIn !== epoch) return false;
          set({ phase: phaseBeforeLoad, lastError: { kind: "loadFailed" } });
          return false;
        }
      },

      start: () => run(),

      retry: () => run(),

      armAutoStart() {
        set({ autoStartArmed: true });
      },

      disarmAutoStart() {
        set({ autoStartArmed: false });
      },

      startIfArmed() {
        if (!get().autoStartArmed) return Promise.resolve(false);
        // run() disarms first, so a second onOnline cannot start twice.
        return run();
      },

      stop() {
        if (get().autoStartArmed) set({ autoStartArmed: false });
        if (get().phase !== "downloading") return;
        runToken += 1;
        const current = detachActive();
        // 1. Optimistic: „przerwane” at once, before the abort reaches the network.
        set((state) => ({
          phase: "stopped",
          datasets: state.datasets.map((entry) => {
            const restored = restoreState(entry);
            return current !== null && entry.info.kind === current.kind
              ? { ...restored, bytesDone: Math.min(current.throttle.latest(), entry.info.sizeBytes) }
              : restored;
          }),
        }));
        // 2. Then abort. Completed datasets stay "done", the partial file stays for retry().
        current?.controller.abort();
      },

      clearError() {
        set({ lastError: null });
      },

      reset() {
        loadToken += 1;
        epoch += 1;
        runToken += 1;
        const current = detachActive();
        previousStates = new Map();
        phaseBeforeLoad = "idle";
        set(initialDataPackData());
        current?.controller.abort();
      },
    };
  });
}

/* ------------------------------------------------------------------ */
/* Selectors – pure, never throw (empty list = zeros)                   */
/* ------------------------------------------------------------------ */

const bytesOf = (entry: DatasetEntry): number =>
  entry.state === "done" ? entry.info.sizeBytes : Math.min(entry.bytesDone, entry.info.sizeBytes);

/**
 * The network came back while load() was running: startIfArmed() from onOnline
 * was rejected then, so start once the load ends – armed and online only.
 */
export function shouldAutoStartAfterLoad(
  previous: Pick<DataPackData, "phase">,
  next: Pick<DataPackData, "phase" | "autoStartArmed">,
  online: boolean | null,
): boolean {
  return previous.phase === "loading" && next.phase !== "loading" && next.autoStartArmed && online === true;
}

export const selectDoneCount = (state: DataPackData): number =>
  state.datasets.filter((entry) => entry.state === "done").length;

export const selectTotalBytes = (state: DataPackData): number =>
  state.datasets.reduce((sum, entry) => sum + entry.info.sizeBytes, 0);

/** Includes partial bytes of interrupted / failed datasets („8,0 / 19,7 MB”). */
export const selectDoneBytes = (state: DataPackData): number =>
  state.datasets.reduce((sum, entry) => sum + bytesOf(entry), 0);

/** What retry() still has to fetch („Ponów · 7,6 MB”). */
export const selectRemainingBytes = (state: DataPackData): number =>
  Math.max(0, selectTotalBytes(state) - selectDoneBytes(state));

/** ConnectionBar „Pobieranie danych 2/5” – null when nothing is downloading. */
export const selectSyncProgress = (state: DataPackData): { readonly done: number; readonly total: number } | null =>
  state.phase === "downloading" ? { done: selectDoneCount(state), total: state.datasets.length } : null;

export const selectDataset =
  (kind: DatasetKind) =>
  (state: DataPackData): DatasetEntry | undefined =>
    state.datasets.find((entry) => entry.info.kind === kind);
