import { createStore } from "zustand/vanilla";

import type { DatasetRowState } from "@/types/components";

/**
 * Steps of one package download, in order. Same union as DownloadStep in
 * src/infrastructure/sync/EventPackageDownloader.ts (the store does not import it).
 */
export type PackageStep = "event" | "stops" | "departures" | "alerts" | "weather" | "saving";

/** Same shape as DownloadProgress: reported after each step ends (completed 1–6 of 6). */
export interface PackageProgress {
  readonly step: PackageStep;
  readonly completed: number;
  readonly total: number;
}

/** Order the downloader reports the steps in. */
export const PACKAGE_STEPS: readonly PackageStep[] = ["event", "stops", "departures", "alerts", "weather", "saving"];

export interface PackageRowDef {
  readonly kind: string;
  /** The row is done once the last of these steps ends. */
  readonly steps: readonly Exclude<PackageStep, "saving">[];
}

/**
 * S02 rows and the downloader steps behind them – the one place to add a row.
 * No map row: map.html and the site plan ship in the APK (PR #45 review).
 */
export const PACKAGE_ROWS = [
  { kind: "lineup", steps: ["event"] },
  { kind: "stops", steps: ["stops"] },
  { kind: "departures", steps: ["departures", "alerts"] },
  { kind: "weather", steps: ["weather"] },
] as const satisfies readonly PackageRowDef[];

export type DatasetKind = (typeof PACKAGE_ROWS)[number]["kind"];

/** The whole package on the phone – one transaction, so one date for every row. */
export interface PackageInfo {
  /** null = never downloaded. */
  readonly downloadedAt: string | null;
  /** A newer version is published (S02 „Stare”). */
  readonly stale: boolean;
}

export interface DataPackStoreDeps {
  /**
   * `stale` comes from here: domain cacheValidity only says whether the event is
   * over or a short-lived cache (10 min – 3 h) expired, not that a newer package exists.
   */
  readonly loadPackageInfo: (eventId: string) => Promise<PackageInfo>;
  /**
   * Downloads the whole package and saves it in one transaction (nothing is saved
   * before the "saving" step). `signal` is checked before each step and before the
   * transaction; an abort throws an error named "AbortError" and saves nothing.
   * No resume: every call starts from the first step.
   */
  readonly downloadPackage: (
    eventId: string,
    onProgress: (progress: PackageProgress) => void,
    signal?: AbortSignal,
  ) => Promise<void>;
}

export type DataPackPhase = "idle" | "loading" | "downloading" | "stopped" | "failed" | "done";

/** Where a download ended: steps done out of all steps („Przerwano przy 50 %”). */
export interface StepsReached {
  readonly completedSteps: number;
  readonly totalSteps: number;
}

export type DownloadFailure = StepsReached & {
  /** "network": the connection dropped (E10d). */
  readonly kind: "network" | "unknown";
  /** The row in progress; null = while saving. */
  readonly failedRow: DatasetKind | null;
};

export type DataPackError = DownloadFailure | { readonly kind: "loadFailed" } | { readonly kind: "notLoaded" };

export interface DatasetEntry {
  readonly kind: DatasetKind;
  readonly state: DatasetRowState;
}

export interface DataPackData extends StepsReached {
  readonly eventId: string | null;
  readonly phase: DataPackPhase;
  /** Always in PACKAGE_ROWS order; empty until the first load() ends. */
  readonly datasets: readonly DatasetEntry[];
  /** The package on the phone (same for every row). */
  readonly downloadedAt: string | null;
  readonly stale: boolean;
  /** Every row is downloaded, the transaction runs – phase is still "downloading". */
  readonly saving: boolean;
  readonly lastError: DataPackError | null;
  /** „Przerwij pobieranie”: where the stopped download was. Cleared by the next start. */
  readonly lastStop: StepsReached | null;
  /** S02 offline: „Pobierz samo, gdy wróci zasięg” – start() runs when the network is back. */
  readonly autoStartArmed: boolean;
}

export interface DataPackState extends DataPackData {
  /**
   * Reads the package info. Reading the same event again keeps phase "failed" /
   * "stopped", the download error and lastStop (E10d stays on screen).
   */
  load(eventId: string): Promise<boolean>;
  /** Downloads the whole package from scratch; waits for a stopped download to end first. */
  start(): Promise<boolean>;
  /** Same as start() – the „Ponów” button; always from the beginning. */
  retry(): Promise<boolean>;
  /** Optimistic: the state changes at once, the download is aborted after. Downloading only. */
  stop(): void;
  /** Download on its own once the network is back (called from connectionStore.onOnline). */
  armAutoStart(): void;
  disarmAutoStart(): void;
  /** Armed: calls start() (which disarms once it really runs); otherwise returns false. */
  startIfArmed(): Promise<boolean>;
  clearError(): void;
  /** Back to the initial state; aborts the download, late progress and results are dropped. */
  reset(): void;
}

export type DataPackStore = ReturnType<typeof createDataPackStore>;

const initialDataPackData = (): DataPackData => ({
  eventId: null,
  phase: "idle",
  datasets: [],
  downloadedAt: null,
  stale: false,
  saving: false,
  completedSteps: 0,
  totalSteps: PACKAGE_STEPS.length,
  lastError: null,
  lastStop: null,
  autoStartArmed: false,
});

const stepIndex = (step: PackageStep): number => PACKAGE_STEPS.indexOf(step);

/** Rows as the package on the phone shows them. */
export function rowsFromInfo(info: PackageInfo): readonly DatasetEntry[] {
  const state: DatasetRowState = info.downloadedAt === null ? "missing" : info.stale ? "stale" : "done";
  return PACKAGE_ROWS.map(({ kind }) => ({ kind, state }));
}

const isRowDone = (row: (typeof PACKAGE_ROWS)[number], lastStep: PackageStep | null): boolean => {
  const last = row.steps[row.steps.length - 1];
  return lastStep !== null && last !== undefined && stepIndex(last) <= stepIndex(lastStep);
};

/**
 * Rows while downloading, after `lastStep` ended (null = before the first progress):
 * rows whose steps ended are "done", the first other one "downloading", the rest "waiting".
 */
export function rowsDuring(lastStep: PackageStep | null): readonly DatasetEntry[] {
  let current = false;
  return PACKAGE_ROWS.map((row) => {
    if (isRowDone(row, lastStep)) return { kind: row.kind, state: "done" };
    if (current) return { kind: row.kind, state: "waiting" };
    current = true;
    return { kind: row.kind, state: "downloading" };
  });
}

/** Every row's steps ended: the downloader writes the transaction now. */
export const isSavingAfter = (lastStep: PackageStep | null): boolean =>
  PACKAGE_ROWS.every((row) => isRowDone(row, lastStep));

export const isDownloadFailure = (error: DataPackError | null): error is DownloadFailure =>
  error !== null && (error.kind === "network" || error.kind === "unknown");

/** Rows back to the package on the phone; the row the download broke at shows C13 „Błąd”. */
export function rowsAfterFailure(info: PackageInfo, error: DataPackError | null): readonly DatasetEntry[] {
  const rows = rowsFromInfo(info);
  if (!isDownloadFailure(error) || error.failedRow === null) return rows;
  return rows.map((row) => (row.kind === error.failedRow ? { ...row, state: "failed" } : row));
}

// RN fetch rejects with TypeError("Network request failed").
const toDownloadError = (error: unknown, failedRow: DatasetKind | null, reached: StepsReached): DownloadFailure =>
  error instanceof TypeError || (error instanceof Error && error.name === "NetworkError")
    ? { kind: "network", failedRow, ...reached }
    : { kind: "unknown", failedRow, ...reached };

const infoOf = (state: Pick<DataPackData, "downloadedAt" | "stale">): PackageInfo => ({
  downloadedAt: state.downloadedAt,
  stale: state.stale,
});

const stepsOf = (state: StepsReached): StepsReached => ({
  completedSteps: state.completedSteps,
  totalSteps: state.totalSteps,
});

interface ActiveDownload {
  readonly controller: AbortController;
  /** Settles when downloadPackage() ends, whatever the outcome. */
  readonly settled: Promise<void>;
}

export function createDataPackStore(deps: DataPackStoreDeps) {
  // Guards against an older load() overwriting a newer one.
  let loadToken = 0;
  // Bumped by reset(): nothing started before it may touch the new state.
  let epoch = 0;
  // Bumped by every run, stop() and reset(): progress of an older run is dropped.
  let runToken = 0;
  let active: ActiveDownload | null = null;
  // The download aborted by stop() / reset() until it really ends – the next run
  // waits for it, so two downloads never write the package at once.
  let settling: Promise<void> | null = null;
  // Phase to come back to after a merging load().
  let phaseBeforeLoad: DataPackPhase = "idle";

  /** Takes the running download away from its run; the caller aborts it. */
  const detachActive = (): ActiveDownload | null => {
    const current = active;
    active = null;
    if (current !== null) settling = current.settled;
    return current;
  };

  /** The date the downloader stamped, read back from the database (fallback: now). */
  const readSaved = async (eventId: string): Promise<PackageInfo> => {
    const now = (): PackageInfo => ({ downloadedAt: new Date().toISOString(), stale: false });
    try {
      const info = await deps.loadPackageInfo(eventId);
      return info.downloadedAt === null ? now() : info;
    } catch {
      return now();
    }
  };

  return createStore<DataPackState>()((set, get) => {
    const run = async (): Promise<boolean> => {
      const { eventId, phase, datasets } = get();
      if (phase === "downloading" || phase === "loading") return false;
      if (eventId === null) {
        set({ lastError: { kind: "notLoaded" } });
        return false;
      }
      // load() failed: the rows to come back to after a failure are unknown.
      if (datasets.length === 0) return false;
      const startedIn = epoch;
      const token = ++runToken;
      const isCurrent = () => startedIn === epoch && token === runToken;
      let lastStep: PackageStep | null = null;

      // The UI switches at once, even if a stopped download still has to end.
      set({
        phase: "downloading",
        lastError: null,
        lastStop: null,
        saving: false,
        completedSteps: 0,
        totalSteps: PACKAGE_STEPS.length,
        // A start that really runs replaces a pending „start when online”. A rejected
        // start (loading, downloading, no event) returned above and keeps it armed.
        autoStartArmed: false,
        datasets: rowsDuring(null),
      });

      const pending = settling;
      if (pending !== null) {
        await pending;
        if (settling === pending) settling = null;
        // stop() / reset() while waiting: end without downloading.
        if (!isCurrent()) return false;
      }

      const controller = new AbortController();
      let download: Promise<void>;
      try {
        download = deps.downloadPackage(
          eventId,
          (progress) => {
            if (!isCurrent()) return;
            lastStep = progress.step;
            set({
              datasets: rowsDuring(progress.step),
              saving: isSavingAfter(progress.step),
              completedSteps: progress.completed,
              totalSteps: progress.total,
            });
          },
          controller.signal,
        );
      } catch (error) {
        download = Promise.reject(error);
      }
      active = {
        controller,
        settled: download.then(
          () => undefined,
          () => undefined,
        ),
      };

      try {
        await download;
      } catch (error) {
        if (active?.controller === controller) active = null;
        // stop() / reset() already set the state; their AbortError is expected.
        if (!isCurrent()) return false;
        const failedRow = rowsDuring(lastStep).find((row) => row.state === "downloading")?.kind ?? null;
        const lastError = toDownloadError(error, failedRow, stepsOf(get()));
        set((state) => ({
          phase: "failed",
          saving: false,
          lastError,
          // Nothing is saved before the last step: the rows show the package on the phone.
          datasets: rowsAfterFailure(infoOf(state), lastError),
        }));
        return false;
      }
      if (active?.controller === controller) active = null;
      if (startedIn !== epoch) return false;

      const saved = await readSaved(eventId);
      if (startedIn !== epoch) return false;
      if (isCurrent()) {
        set({ ...saved, phase: "done", saving: false, datasets: rowsFromInfo(saved) });
        return true;
      }
      // Race: stop() came, but the transaction had already run – the package is saved.
      set((state) =>
        state.phase === "stopped"
          ? { ...saved, phase: "done", lastStop: null, datasets: rowsFromInfo(saved) }
          : // A new run is going: only the package on the phone changes, not its rows or phase.
            saved,
      );
      return false;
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
          ...(merging ? null : initialDataPackData()),
          eventId,
          phase: "loading",
          // A download error stays (E10d banner); a load error is retried now.
          lastError: merging && isDownloadFailure(before.lastError) ? before.lastError : null,
          lastStop: merging ? before.lastStop : null,
          // The wish to download belongs to the event.
          autoStartArmed: merging && before.autoStartArmed,
        });
        try {
          const info = await deps.loadPackageInfo(eventId);
          if (token !== loadToken || startedIn !== epoch) return false;
          if (info.downloadedAt !== null && !info.stale) {
            set({ ...info, datasets: rowsFromInfo(info), phase: "done", lastError: null, lastStop: null });
            return true;
          }
          const keep = phaseBeforeLoad === "failed" || phaseBeforeLoad === "stopped";
          set((state) => ({
            ...info,
            datasets: rowsAfterFailure(info, state.lastError),
            phase: keep ? phaseBeforeLoad : "idle",
          }));
          return true;
        } catch {
          if (token !== loadToken || startedIn !== epoch) return false;
          set({ phase: phaseBeforeLoad, lastError: { kind: "loadFailed" } });
          return false;
        }
      },

      start: () => run(),

      retry: () => run(),

      stop() {
        if (get().autoStartArmed) set({ autoStartArmed: false });
        if (get().phase !== "downloading") return;
        runToken += 1;
        const current = detachActive();
        // 1. Optimistic: „przerwane” at once, before the abort reaches the downloader.
        set((state) => ({
          phase: "stopped",
          saving: false,
          lastStop: stepsOf(state),
          datasets: rowsFromInfo(infoOf(state)),
        }));
        // 2. Then abort. Nothing is saved – unless the transaction already ran (race, see run()).
        current?.controller.abort();
      },

      armAutoStart() {
        set({ autoStartArmed: true });
      },

      disarmAutoStart() {
        set({ autoStartArmed: false });
      },

      startIfArmed() {
        if (!get().autoStartArmed) return Promise.resolve(false);
        // run() disarms when it starts, so a second onOnline cannot start twice.
        return run();
      },

      clearError() {
        set({ lastError: null });
      },

      reset() {
        loadToken += 1;
        epoch += 1;
        runToken += 1;
        const current = detachActive();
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

/**
 * A download (first, resumed, or one that won the race against stop()) has just
 * saved the package: the line-up on the phone changed, so lineupStore must read
 * it again (Plan and the ConnectionBar showed „Brak danych” until a restart).
 * Only "downloading" / "stopped" → "done": load() reading a package that was
 * already there (loading → done) changes nothing, and "failed" / "stopped"
 * save nothing.
 */
export function shouldReloadLineup(
  previous: Pick<DataPackData, "phase">,
  next: Pick<DataPackData, "phase">,
): boolean {
  return next.phase === "done" && (previous.phase === "downloading" || previous.phase === "stopped");
}

/** Steps done out of all steps, 0–100, rounded; 0 for odd input. */
export function stepsPercent({ completedSteps, totalSteps }: StepsReached): number {
  if (!Number.isFinite(completedSteps) || !Number.isFinite(totalSteps) || totalSteps <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((completedSteps / totalSteps) * 100)));
}

/** Package progress „33 %” = completed / total steps of the current download. */
export const selectPackagePercent = (state: StepsReached): number => stepsPercent(state);

export const selectDoneCount = (state: Pick<DataPackData, "datasets">): number =>
  state.datasets.filter((entry) => entry.state === "done").length;

/** ConnectionBar „Pobieranie danych 2/4” – null when nothing is downloading. */
export const selectSyncProgress = (state: DataPackData): { readonly done: number; readonly total: number } | null =>
  state.phase === "downloading" ? { done: selectDoneCount(state), total: state.datasets.length } : null;

export const selectDataset =
  (kind: DatasetKind) =>
  (state: DataPackData): DatasetEntry | undefined =>
    state.datasets.find((entry) => entry.kind === kind);
