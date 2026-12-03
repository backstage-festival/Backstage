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
 * TODO(review): no map row – Marceli decides whether to drop it or show it as „w aplikacji”.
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
   * TODO(#32): read from the event table (event.downloadedAt, as lineupStore does).
   * `stale` comes from here: domain cacheValidity only says whether the event is
   * over or a short-lived cache (10 min – 3 h) expired, not that a newer package exists.
   */
  readonly loadPackageInfo: (eventId: string) => Promise<PackageInfo>;
  /**
   * Downloads the whole package and saves it in one transaction (nothing is saved
   * before the "saving" step). No abort, no resume.
   * TODO(#32): EventPackageDownloader.download.bind(downloader) – no adapter needed.
   */
  readonly downloadPackage: (eventId: string, onProgress: (progress: PackageProgress) => void) => Promise<void>;
}

export type DataPackPhase = "idle" | "loading" | "downloading" | "failed" | "done";

export type DataPackError =
  /** Connection dropped while downloading (E10d). failedRow null = while saving. */
  | { readonly kind: "network"; readonly failedRow: DatasetKind | null }
  | { readonly kind: "unknown"; readonly failedRow: DatasetKind | null }
  | { readonly kind: "loadFailed" }
  | { readonly kind: "notLoaded" };

export interface DatasetEntry {
  readonly kind: DatasetKind;
  readonly state: DatasetRowState;
}

export interface DataPackData {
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
  /** S02 offline: „Pobierz samo, gdy wróci zasięg” – start() runs when the network is back. */
  readonly autoStartArmed: boolean;
}

export interface DataPackState extends DataPackData {
  /**
   * Reads the package info. Reading the same event again keeps phase "failed"
   * and the download error (E10d stays on screen).
   */
  load(eventId: string): Promise<boolean>;
  /** Downloads the whole package from scratch. */
  start(): Promise<boolean>;
  /** Same as start() – the „Ponów” button; always from the beginning. */
  retry(): Promise<boolean>;
  /** Download on its own once the network is back (called from connectionStore.onOnline). */
  armAutoStart(): void;
  disarmAutoStart(): void;
  /** Armed: calls start() (which disarms once it really runs); otherwise returns false. */
  startIfArmed(): Promise<boolean>;
  clearError(): void;
  /** Back to the initial state; late progress and results are dropped. */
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
  lastError: null,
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

const isDownloadError = (error: DataPackError | null): boolean =>
  error !== null && (error.kind === "network" || error.kind === "unknown");

// RN fetch rejects with TypeError("Network request failed").
const toDownloadError = (error: unknown, failedRow: DatasetKind | null): DataPackError =>
  error instanceof TypeError || (error instanceof Error && error.name === "NetworkError")
    ? { kind: "network", failedRow }
    : { kind: "unknown", failedRow };

export function createDataPackStore(deps: DataPackStoreDeps) {
  // Guards against an older load() overwriting a newer one.
  let loadToken = 0;
  // Bumped by reset(): nothing started before it may touch the new state.
  let epoch = 0;
  // Bumped by every run and reset(): progress of an older run is dropped.
  let runToken = 0;
  // Phase to come back to after a merging load().
  let phaseBeforeLoad: DataPackPhase = "idle";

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
      // Nothing is saved before the last step, so a failure puts these back.
      const before = datasets;
      let lastStep: PackageStep | null = null;

      set({
        phase: "downloading",
        lastError: null,
        saving: false,
        // A start that really runs replaces a pending „start when online”. A rejected
        // start (loading, downloading, no event) returned above and keeps it armed.
        autoStartArmed: false,
        datasets: rowsDuring(null),
      });

      try {
        await deps.downloadPackage(eventId, (progress) => {
          if (!isCurrent()) return;
          lastStep = progress.step;
          set({ datasets: rowsDuring(progress.step), saving: isSavingAfter(progress.step) });
        });
      } catch (error) {
        if (!isCurrent()) return false;
        const failedRow = rowsDuring(lastStep).find((row) => row.state === "downloading")?.kind ?? null;
        set({ phase: "failed", saving: false, lastError: toDownloadError(error, failedRow), datasets: before });
        return false;
      }
      if (!isCurrent()) return false;

      // The date the downloader stamped, read back from the database.
      let downloadedAt: string;
      try {
        const info = await deps.loadPackageInfo(eventId);
        downloadedAt = info.downloadedAt ?? new Date().toISOString();
      } catch {
        // The package is saved anyway; the downloader stamps now() too.
        downloadedAt = new Date().toISOString();
      }
      if (!isCurrent()) return false;
      set({
        phase: "done",
        saving: false,
        downloadedAt,
        stale: false,
        datasets: rowsFromInfo({ downloadedAt, stale: false }),
      });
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
          ...(merging ? null : initialDataPackData()),
          eventId,
          phase: "loading",
          // A download error stays (E10d banner); a load error is retried now.
          lastError: merging && isDownloadError(before.lastError) ? before.lastError : null,
          // The wish to download belongs to the event.
          autoStartArmed: merging && before.autoStartArmed,
        });
        try {
          const info = await deps.loadPackageInfo(eventId);
          if (token !== loadToken || startedIn !== epoch) return false;
          const datasets = rowsFromInfo(info);
          const fresh = info.downloadedAt !== null && !info.stale;
          set(
            fresh
              ? { ...info, datasets, phase: "done", lastError: null }
              : { ...info, datasets, phase: phaseBeforeLoad === "failed" ? "failed" : "idle" },
          );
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
        phaseBeforeLoad = "idle";
        set(initialDataPackData());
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

export const selectDoneCount = (state: Pick<DataPackData, "datasets">): number =>
  state.datasets.filter((entry) => entry.state === "done").length;

/** ConnectionBar „Pobieranie danych 2/4” – null when nothing is downloading. */
export const selectSyncProgress = (state: DataPackData): { readonly done: number; readonly total: number } | null =>
  state.phase === "downloading" ? { done: selectDoneCount(state), total: state.datasets.length } : null;

export const selectDataset =
  (kind: DatasetKind) =>
  (state: DataPackData): DatasetEntry | undefined =>
    state.datasets.find((entry) => entry.kind === kind);
