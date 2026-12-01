/**
 * Pure view mappers for S02 · Przygotuj się (E02a–c, E10d). No React, no stores.
 * Input: the data pack store data, the network state and the clock.
 */
import { formatTime } from "@/components/mappers";
import {
  type DataPackData,
  type DatasetEntry,
  type DatasetKind,
  selectDoneBytes,
  selectDoneCount,
  selectRemainingBytes,
  selectTotalBytes,
} from "@/store/dataPackStore";
import { strings } from "@/strings";
import type { ButtonVariant, DatasetRowProps, IconName } from "@/types/components";

import { dayKeyOf } from "./planRows";

const p = strings.prepare;
const SEPARATOR = strings.common.separator;

/** Same unit as the mock and the datasets.size_bytes column: 1 MB = 1 000 000 B. */
export const BYTES_PER_MB = 1_000_000;
/** The time estimate needs at least this much of the current attempt. */
export const ETA_MIN_ELAPSED_MS = 2_000;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1_000;
/** A dataset that is not done never shows 100 %. */
const MAX_PARTIAL_PERCENT = 99;
const INVALID_DATE = "–";

/** Icons checked against E02: line-up = plan, stops = pin, departures = the Powrót bus. */
export const DATASET_ICONS: Readonly<Record<DatasetKind, IconName>> = {
  lineup: "plan",
  map: "map",
  stops: "pin",
  departures: "return",
  weather: "weather",
};

export type PrepareVariant = "loading" | "start" | "downloading" | "stopped" | "failed" | "done" | "offline";

export interface DatasetRowData extends Omit<DatasetRowProps, "testID"> {
  readonly key: DatasetKind;
}

export interface ProgressSummaryData {
  /** „2 z 5 gotowe”, „Zbiory · 5” */
  readonly left: string;
  /** „8,0 / 19,7 MB”, „razem 19,7 MB”, „zostało 7,6 MB” */
  readonly right: string;
  readonly accessibilityLabel: string;
}

export type PrepareActionKind = "start" | "stop" | "retry" | "toPlan" | "arm" | "disarm";

export interface PrepareActionData {
  readonly kind: PrepareActionKind;
  readonly label: string;
  readonly variant: Extract<ButtonVariant, "primary" | "secondary">;
  readonly icon?: IconName;
  /** Line under the button; also the button's TalkBack hint. */
  readonly caption: string | null;
  /** Set = the button is disabled, the reason is shown and read. */
  readonly disabledReason?: string;
}

export interface PrepareBanner {
  readonly title: string;
  readonly body: string;
  readonly accessibilityLabel: string;
}

export interface ReadyCardData {
  /** „5/5 zbiorów” */
  readonly band: string;
  /** „19,7 MB” */
  readonly bandTrailing: string;
  readonly title: string;
  /** „Aktualne na dziś 14:05 · odjazdy do 4.07” */
  readonly meta: string;
  readonly accessibilityLabel: string;
}

export interface OfflineNotice {
  readonly eyebrow: string;
  readonly title: string;
  readonly body: string;
}

export interface PrepareView {
  readonly variant: PrepareVariant;
  /** Text under the title; null in E02c / E10d. */
  readonly body: string | null;
  readonly banner: PrepareBanner | null;
  readonly ready: ReadyCardData | null;
  readonly offline: OfflineNotice | null;
  readonly summary: ProgressSummaryData;
  readonly rows: readonly DatasetRowData[];
  readonly action: PrepareActionData | null;
}

/* ------------------------------------------------------------------ */
/* Numbers and dates                                                    */
/* ------------------------------------------------------------------ */

const safeBytes = (bytes: number): number => (Number.isFinite(bytes) ? Math.max(0, Math.round(bytes)) : 0);

/**
 * Number of MB with a decimal comma: „18” for a size that is exactly whole
 * (E02a „18 MB”), otherwise one decimal – also „8,0” (E02b „8,0 / 19,7 MB”).
 */
export function mbValue(bytes: number): string {
  const b = safeBytes(bytes);
  if (b % BYTES_PER_MB === 0) return String(b / BYTES_PER_MB);
  return (b / BYTES_PER_MB).toFixed(1).replace(".", ",");
}

/** 300 000 → „0,3 MB”, 18 000 000 → „18 MB”. */
export function formatMb(bytes: number): string {
  return p.megabytes(mbValue(bytes));
}

/** „11,5 / 18 MB” */
export function formatProgressMb(done: number, total: number): string {
  return p.progressBytes(mbValue(done), mbValue(total));
}

/** 0–100, rounded; below 100 while the dataset is not done (E02b: 11,5 / 18 → 64). */
export function percentOf(entry: DatasetEntry): number {
  if (entry.state === "done") return 100;
  const size = entry.info.sizeBytes;
  if (size <= 0) return 0;
  return Math.min(MAX_PARTIAL_PERCENT, Math.max(0, Math.round((entry.bytesDone / size) * 100)));
}

const progressOf = (entry: DatasetEntry): number =>
  entry.info.sizeBytes <= 0 ? 0 : Math.min(1, Math.max(0, entry.bytesDone / entry.info.sizeBytes));

const isValidDate = (iso: string): boolean => !Number.isNaN(Date.parse(iso));

/** „2027-07-04T…” → „4.07” (Europe/Warsaw). */
export function shortDay(iso: string): string {
  if (!isValidDate(iso)) return INVALID_DATE;
  const [, month = 1, day = 1] = dayKeyOf(iso).split("-").map(Number);
  return p.meta.day(day, String(month).padStart(2, "0"));
}

/** „dziś 14:02” on the same day, otherwise „28.06, 19:12”. */
export function whenLabel(iso: string, now: Date): string {
  if (!isValidDate(iso)) return INVALID_DATE;
  const time = formatTime(iso);
  return dayKeyOf(iso) === dayKeyOf(now) ? p.meta.today(time) : p.meta.dateTime(shortDay(iso), time);
}

/**
 * Seconds left for the dataset being downloaded: speed of the current attempt
 * = (bytesDone − startedAtBytes) / (now − startedAtMs), so a resumed download
 * does not count the bytes it already had. null until there is enough data.
 */
export function etaSeconds(entry: DatasetEntry, nowMs: number): number | null {
  if (entry.startedAtMs === null || entry.startedAtBytes === null) return null;
  const elapsedMs = nowMs - entry.startedAtMs;
  if (elapsedMs < ETA_MIN_ELAPSED_MS) return null;
  const transferred = entry.bytesDone - entry.startedAtBytes;
  if (transferred <= 0) return null;
  const remaining = Math.max(0, entry.info.sizeBytes - entry.bytesDone);
  const seconds = remaining / (transferred / elapsedMs) / MS_PER_SECOND;
  return Math.max(1, Math.round(seconds));
}

/** „ok. 20 s” below a minute, then „ok. 3 min”; with the spoken form. */
export function formatEta(seconds: number): { readonly label: string; readonly spoken: string } {
  if (seconds < SECONDS_PER_MINUTE) {
    return { label: p.meta.etaSeconds(seconds), spoken: p.a11y.etaSeconds(seconds) };
  }
  const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
  return { label: p.meta.etaMinutes(minutes), spoken: p.a11y.etaMinutes(minutes) };
}

/* ------------------------------------------------------------------ */
/* Rows                                                                 */
/* ------------------------------------------------------------------ */

const extraOf = (kind: DatasetKind): string | null =>
  kind === "departures" || kind === "weather" ? p.datasetExtra[kind] : null;

const present = (parts: readonly (string | null)[]): readonly string[] =>
  parts.filter((part): part is string => part !== null);

/** Interrupted by „Przerwij” or a failure – part of the file is on the phone. */
const isPartial = (entry: DatasetEntry): boolean =>
  entry.bytesDone > 0 && entry.bytesDone < entry.info.sizeBytes;

/**
 * DatasetRow props for one dataset. `variant` matters for done rows only:
 * „pobrano dziś 14:02” while downloading, „dziś 14:02” in E02c / E10d.
 */
export function toDatasetRow(entry: DatasetEntry, variant: PrepareVariant, now: Date): DatasetRowData {
  const { info, state } = entry;
  const name = p.dataset[info.kind];
  const size = formatMb(info.sizeBytes);
  const extra = extraOf(info.kind);
  const pct = percentOf(entry);
  const progressText = formatProgressMb(entry.bytesDone, info.sizeBytes);
  const interrupted = p.meta.interruptedAt(progressText);
  const row = (meta: readonly (string | null)[], spoken: readonly (string | null)[]): DatasetRowData => ({
    key: info.kind,
    name,
    state,
    icon: DATASET_ICONS[info.kind],
    meta: present(meta).join(SEPARATOR),
    accessibilityLabel: p.a11y.row(name, present(spoken)),
  });

  switch (state) {
    case "missing":
      // After „Przerwij” the row keeps its C13 state, the meta says where it stopped.
      return isPartial(entry)
        ? row([interrupted], [size, p.a11y.interruptedAtPercent(pct)])
        : row([size, extra, p.meta.notDownloaded], [size, extra, p.meta.notDownloaded]);
    case "stale": {
      if (isPartial(entry)) return row([interrupted], [size, p.a11y.stale, p.a11y.interruptedAtPercent(pct)]);
      const when = info.downloadedAt === null ? null : p.meta.downloadedAt(whenLabel(info.downloadedAt, now));
      return row([size, when], [size, p.a11y.stale, when]);
    }
    case "waiting":
      return isPartial(entry)
        ? row([progressText], [size, p.a11y.percent(pct), p.a11y.waiting])
        : row([size, extra], [size, extra, p.a11y.waiting]);
    case "downloading": {
      const seconds = etaSeconds(entry, now.getTime());
      const eta = seconds === null ? null : formatEta(seconds);
      return {
        ...row([progressText], [size, p.a11y.percent(pct), eta?.spoken ?? null]),
        ...(eta === null ? null : { metaTail: eta.label }),
        progress: progressOf(entry),
        percent: p.row.percent(pct),
      };
    }
    case "done": {
      const when = info.downloadedAt === null ? null : whenLabel(info.downloadedAt, now);
      const compact = variant === "done" || variant === "failed";
      const downloaded = when === null ? null : p.meta.downloadedAt(when);
      return row([size, compact ? when : downloaded], [size, downloaded]);
    }
    case "failed":
      return { ...row([interrupted], [p.a11y.failed, p.a11y.interruptedAtPercent(pct)]), progress: progressOf(entry) };
  }
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */

const isDownloadError = (data: DataPackData): boolean =>
  data.lastError !== null && (data.lastError.kind === "network" || data.lastError.kind === "unknown");

/**
 * Which S02 / E02 / E10 variant to show. Priority: done → failed (E10d, also
 * offline) → downloading → offline → stopped (also a reload with partial bytes)
 * → start. No rows yet = loading.
 */
export function prepareVariant(data: DataPackData, online: boolean | null): PrepareVariant {
  if (data.datasets.length === 0) return "loading";
  if (data.datasets.every((entry) => entry.state === "done")) return "done";
  // A reload keeps the download error – E10d stays while the list is read again.
  if (data.phase === "failed" || (data.phase === "loading" && isDownloadError(data))) return "failed";
  if (data.phase === "downloading") return "downloading";
  if (online === false) return "offline";
  if (data.phase === "stopped") return "stopped";
  // A reload after „Przerwij” hides the stopped phase; partial bytes still mean
  // „Wznów”, so the button does not flash „Pobierz dane wydarzenia”.
  if (data.phase === "loading" && data.datasets.some((entry) => entry.state !== "done" && isPartial(entry))) {
    return "stopped";
  }
  return "start";
}

/** ProgressSummary: eyebrow on the left, MB on the right. */
export function progressSummary(data: DataPackData, variant: PrepareVariant): ProgressSummaryData {
  const total = data.datasets.length;
  const done = selectDoneCount(data);
  if (variant === "downloading") {
    const doneBytes = selectDoneBytes(data);
    const totalBytes = selectTotalBytes(data);
    const left = p.summary.done(done, total);
    return {
      left,
      right: formatProgressMb(doneBytes, totalBytes),
      accessibilityLabel: p.a11y.summary(left, p.a11y.progressBytes(mbValue(doneBytes), mbValue(totalBytes))),
    };
  }
  if (variant === "failed") {
    const left = p.summary.done(done, total);
    const right = p.summary.remaining(formatMb(selectRemainingBytes(data)));
    return { left, right, accessibilityLabel: p.a11y.summary(left, right) };
  }
  const right = p.summary.total(formatMb(selectTotalBytes(data)));
  return { left: p.summary.count(total), right, accessibilityLabel: p.a11y.summary(p.a11y.count(total), right) };
}

/** Where retry() resumes: the failed dataset, else the first interrupted one. */
function resumeFromLabel(data: DataPackData): string | null {
  const entry =
    data.datasets.find((item) => item.state === "failed") ??
    data.datasets.find((item) => item.state !== "done" && isPartial(item));
  return entry === undefined || entry.bytesDone <= 0 ? null : formatMb(entry.bytesDone);
}

/** The one button and the line under it. */
export function prepareAction(data: DataPackData, variant: PrepareVariant): PrepareActionData | null {
  const a = p.action;
  const remaining = formatMb(selectRemainingBytes(data));
  switch (variant) {
    case "loading":
      return null;
    case "start":
      return { kind: "start", label: a.start, variant: "primary", icon: "download", caption: a.startCaption(remaining) };
    case "downloading":
      return { kind: "stop", label: a.stop, variant: "secondary", caption: a.stopCaption };
    case "failed":
      return {
        kind: "retry",
        label: a.retry(remaining),
        variant: "primary",
        icon: "sync",
        caption: a.resumeCaption(resumeFromLabel(data)),
      };
    case "stopped":
      return {
        kind: "retry",
        label: a.resume(remaining),
        variant: "primary",
        icon: "sync",
        caption: a.resumeCaption(resumeFromLabel(data)),
      };
    case "done":
      return { kind: "toPlan", label: a.toPlan, variant: "primary", icon: "arrowRight", caption: a.toPlanCaption };
    case "offline":
      // „Pobierz samo, gdy wróci zasięg” – connectionStore.onOnline calls startIfArmed().
      return data.autoStartArmed
        ? {
            kind: "disarm",
            label: strings.dataPack.autoStart.disarm,
            variant: "secondary",
            caption: strings.dataPack.autoStart.armedCaption,
          }
        : { kind: "arm", label: p.offline.action, variant: "secondary", caption: null };
  }
}

/** E10d banner; null outside the failed variant. */
export function prepareBanner(data: DataPackData, variant: PrepareVariant): PrepareBanner | null {
  const error = data.lastError;
  if (variant !== "failed" || error === null) return null;
  if (error.kind !== "network" && error.kind !== "unknown") return null;
  const where = p.datasetLocative[error.failedKind];
  const done = selectDoneCount(data);
  const total = data.datasets.length;
  const body = error.kind === "network" ? p.banner.network(where, done, total) : p.banner.unknown(where, done, total);
  return { title: p.banner.title, body, accessibilityLabel: p.a11y.banner(p.banner.title, body) };
}

/** E02c card: newest downloadedAt and the departures validTo. */
export function readyCard(data: DataPackData, variant: PrepareVariant, now: Date): ReadyCardData | null {
  if (variant !== "done") return null;
  const total = data.datasets.length;
  const times = data.datasets
    .map((entry) => (entry.info.downloadedAt === null ? Number.NaN : Date.parse(entry.info.downloadedAt)))
    .filter((ms) => !Number.isNaN(ms));
  const latest = times.length === 0 ? null : new Date(Math.max(...times)).toISOString();
  const departuresValidTo = data.datasets.find((entry) => entry.info.kind === "departures")?.info.validTo ?? null;
  const parts = present([
    latest === null ? null : p.ready.meta(whenLabel(latest, now)),
    departuresValidTo === null || !isValidDate(departuresValidTo)
      ? null
      : p.ready.departuresUntil(shortDay(departuresValidTo)),
  ]);
  const band = p.ready.band(selectDoneCount(data), total);
  const bandTrailing = formatMb(selectTotalBytes(data));
  return {
    band,
    bandTrailing,
    title: p.ready.title,
    meta: parts.join(SEPARATOR),
    accessibilityLabel: p.a11y.ready(p.a11y.summary(band, bandTrailing), p.ready.title, parts.join(", ")),
  };
}

const bodyOf = (variant: PrepareVariant): string | null => {
  switch (variant) {
    case "start":
    case "stopped":
      return p.body.start;
    case "downloading":
      return p.body.downloading;
    // S02 offline: only the „Pobieranie niemożliwe” notice, no E02a text.
    case "offline":
    case "loading":
    case "failed":
    case "done":
      return null;
  }
};

/** Everything the S02 modal shows, in one pure call. */
export function buildPrepareView(data: DataPackData, online: boolean | null, now: Date): PrepareView {
  const variant = prepareVariant(data, online);
  return {
    variant,
    body: bodyOf(variant),
    banner: prepareBanner(data, variant),
    ready: readyCard(data, variant, now),
    offline: variant === "offline" ? { eyebrow: p.offline.eyebrow, title: p.offline.title, body: p.offline.body } : null,
    summary: progressSummary(data, variant),
    rows: data.datasets.map((entry) => toDatasetRow(entry, variant, now)),
    action: prepareAction(data, variant),
  };
}

/* ------------------------------------------------------------------ */
/* TalkBack announcements (S02 progress announcements)                  */
/* ------------------------------------------------------------------ */

/** Progress of the current dataset is announced at these steps only. */
export const ANNOUNCE_PROGRESS_STEPS: readonly number[] = [25, 50, 75];
/** At most one progress announcement per 10 s (as the C06 compass). */
export const ANNOUNCE_PROGRESS_INTERVAL_MS = 10_000;

export interface AnnouncementSnapshot {
  readonly variant: PrepareVariant;
  readonly doneCount: number;
  readonly total: number;
  /** The dataset being downloaded right now. */
  readonly currentKind: DatasetKind | null;
  readonly currentPercent: number | null;
  /** Memory: when anything was announced last (null = never). */
  readonly lastAnnouncedAtMs: number | null;
  /** Memory: highest progress step already announced, per dataset – kept across stop / resume. */
  readonly announcedStep: { readonly kind: DatasetKind; readonly step: number } | null;
}

/** Highest step reached: 64 % → 50, 20 % → 0. */
export function progressStep(percent: number): number {
  let reached = 0;
  for (const step of ANNOUNCE_PROGRESS_STEPS) if (percent >= step) reached = step;
  return reached;
}

/** Snapshot of the store for announcements; memory fields start empty. */
export function announcementSnapshot(data: DataPackData, variant: PrepareVariant): AnnouncementSnapshot {
  const current = data.datasets.find((entry) => entry.state === "downloading") ?? null;
  return {
    variant,
    doneCount: selectDoneCount(data),
    total: data.datasets.length,
    currentKind: current === null ? null : current.info.kind,
    currentPercent: current === null ? null : percentOf(current),
    lastAnnouncedAtMs: null,
    announcedStep: null,
  };
}

const datasetDoneText = (kind: DatasetKind, done: number, total: number): string =>
  strings.dataPack.announce.datasetDone(p.dataset[kind], strings.dataPack.datasetGender[kind], done, total);

/**
 * What TalkBack should say between two snapshots (null = nothing). Events –
 * start, a dataset done, stop, all done – always; progress of the current
 * dataset only at 25 / 50 / 75 %, once per step, and at most every 10 s.
 * A failure is not announced here: the E10d banner is a live region.
 * Memory (lastAnnouncedAtMs, announcedStep) is read from `previous`.
 */
export function prepareAnnouncement(
  previous: AnnouncementSnapshot | null,
  next: AnnouncementSnapshot,
  nowMs: number,
): string | null {
  // First look at the screen: TalkBack reads it on its own.
  if (previous === null) return null;
  const a = strings.dataPack.announce;
  if (next.variant === "done") return previous.variant === "done" ? null : a.complete;
  if (next.variant === "stopped" && previous.variant === "downloading") return a.stopped;
  if (next.variant !== "downloading") return null;
  if (previous.variant !== "downloading") return a.started;
  if (next.doneCount > previous.doneCount) {
    return previous.currentKind === null
      ? p.summary.done(next.doneCount, next.total)
      : datasetDoneText(previous.currentKind, next.doneCount, next.total);
  }

  if (next.currentKind === null || next.currentPercent === null) return null;
  const step = progressStep(next.currentPercent);
  const announced = previous.announcedStep?.kind === next.currentKind ? previous.announcedStep.step : 0;
  if (step <= announced) return null;
  if (previous.lastAnnouncedAtMs !== null && nowMs - previous.lastAnnouncedAtMs < ANNOUNCE_PROGRESS_INTERVAL_MS) {
    return null;
  }
  return a.progress(p.dataset[next.currentKind], step);
}

/**
 * One step of the announcer: the text (or null) and the snapshot to keep as
 * `previous` next time. After any announcement the current step counts as
 * said, so a resume at 64 % does not announce 50 % again.
 */
export function advanceAnnouncement(
  previous: AnnouncementSnapshot | null,
  next: AnnouncementSnapshot,
  nowMs: number,
): { readonly text: string | null; readonly state: AnnouncementSnapshot } {
  const text = prepareAnnouncement(previous, next, nowMs);
  const kept: AnnouncementSnapshot = {
    ...next,
    lastAnnouncedAtMs: previous?.lastAnnouncedAtMs ?? null,
    announcedStep: previous?.announcedStep ?? null,
  };
  if (text === null) return { text, state: kept };
  const step = next.currentPercent === null ? 0 : progressStep(next.currentPercent);
  const keepHigher =
    kept.announcedStep !== null && kept.announcedStep.kind === next.currentKind && kept.announcedStep.step > step;
  return {
    text,
    state: {
      ...kept,
      lastAnnouncedAtMs: nowMs,
      announcedStep:
        next.currentKind === null || keepHigher ? kept.announcedStep : { kind: next.currentKind, step },
    },
  };
}
