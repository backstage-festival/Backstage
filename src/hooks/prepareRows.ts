/**
 * Pure view mappers for S02 · Przygotuj się (E02a–c, E10d). No React, no stores.
 * Input: the data pack store data, the network state and the clock.
 *
 * One package download (EventPackageDownloader): no sizes or time estimates.
 * The percent is steps done / all steps of the download.
 */
import { formatTime } from "@/components/mappers";
import {
  type DataPackData,
  type DatasetEntry,
  type DatasetKind,
  isDownloadFailure,
  selectDoneCount,
  selectPackagePercent,
  type StepsReached,
  stepsPercent,
} from "@/store/dataPackStore";
import { strings } from "@/strings";
import type { ButtonVariant, DatasetRowProps, IconName } from "@/types/components";

import { dayKeyOf } from "./planRows";

const p = strings.prepare;
const SEPARATOR = strings.common.separator;
const INVALID_DATE = "–";

/** Icons checked against E02: line-up = plan, stops = pin, departures = the Powrót bus. */
export const DATASET_ICONS: Readonly<Record<DatasetKind, IconName>> = {
  lineup: "plan",
  stops: "pin",
  departures: "return",
  weather: "weather",
};

export type PrepareVariant = "loading" | "start" | "downloading" | "stopped" | "failed" | "done" | "offline";

export interface DatasetRowData extends Omit<DatasetRowProps, "testID"> {
  readonly key: DatasetKind;
}

/** Package bar under the summary line: ink while downloading, error after E10d, secondary after „Przerwij”. */
export type SummaryBarTone = "ink" | "error" | "secondary";

export interface SummaryBar {
  /** 0–1 */
  readonly progress: number;
  readonly tone: SummaryBarTone;
}

export interface ProgressSummaryData {
  /** „Zbiory · 4”, „2 z 4 gotowe”, „Zapisywanie…”, „Przerwano przy 50%” */
  readonly label: string;
  /** „33%” on the right – downloading only. */
  readonly percent: string | null;
  readonly bar: SummaryBar | null;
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
  /** „4/4 zbiorów” */
  readonly band: string;
  readonly title: string;
  /** „Aktualne na dziś 14:05” */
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
  /** Text under the title; null in E02c / E10d / offline. */
  readonly body: string | null;
  readonly banner: PrepareBanner | null;
  /** After „Przerwij pobieranie”: plain notice over the list (not an error). */
  readonly stoppedNotice: string | null;
  readonly ready: ReadyCardData | null;
  readonly offline: OfflineNotice | null;
  readonly summary: ProgressSummaryData;
  readonly rows: readonly DatasetRowData[];
  readonly action: PrepareActionData | null;
}

/* ------------------------------------------------------------------ */
/* Dates                                                                */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Rows                                                                 */
/* ------------------------------------------------------------------ */

const extraOf = (kind: DatasetKind): string | null =>
  kind === "departures" || kind === "weather" ? p.datasetExtra[kind] : null;

const present = (parts: readonly (string | null)[]): readonly string[] =>
  parts.filter((part): part is string => part !== null);

/**
 * DatasetRow props for one row. `downloadedAt` is the package date (one for
 * every row). Done rows: „pobrano” while downloading (not saved yet),
 * „dziś 14:02” in E02c / E10d, „pobrano dziś 14:02” elsewhere.
 */
export function toDatasetRow(
  entry: DatasetEntry,
  variant: PrepareVariant,
  downloadedAt: string | null,
  now: Date,
): DatasetRowData {
  const { kind, state } = entry;
  const name = p.dataset[kind];
  const extra = extraOf(kind);
  const when = downloadedAt === null ? null : whenLabel(downloadedAt, now);
  const row = (meta: readonly (string | null)[], spoken: readonly (string | null)[]): DatasetRowData => ({
    key: kind,
    name,
    state,
    icon: DATASET_ICONS[kind],
    meta: present(meta).join(SEPARATOR),
    accessibilityLabel: p.a11y.row(name, present(spoken)),
  });

  switch (state) {
    case "missing":
      return row([extra, p.meta.notDownloaded], [extra, p.meta.notDownloaded]);
    case "stale": {
      const downloaded = when === null ? null : p.meta.downloadedAt(when);
      return row([downloaded], [p.a11y.stale, downloaded]);
    }
    case "waiting":
      return row([extra], [extra, p.a11y.waiting]);
    case "downloading":
      // As waiting: only the extra; „Pobiera” on the right says the rest.
      return row([extra], [extra, p.a11y.downloading]);
    case "done": {
      if (variant === "downloading" || when === null) return row([p.meta.downloaded], [p.meta.downloaded]);
      const downloaded = p.meta.downloadedAt(when);
      const compact = variant === "done" || variant === "failed";
      return row([compact ? when : downloaded], [downloaded]);
    }
    case "failed":
      // E10d: the row the connection dropped at.
      return row([p.meta.notSaved], [p.a11y.failed, p.meta.notSaved]);
  }
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */

/**
 * Which S02 / E02 / E10 variant to show. Priority: downloading → failed
 * (E10d, also offline and while the list is read again) → done → offline →
 * stopped → start. No rows yet = loading.
 */
export function prepareVariant(data: DataPackData, online: boolean | null): PrepareVariant {
  if (data.datasets.length === 0) return "loading";
  if (data.phase === "downloading") return "downloading";
  if (data.phase === "failed" || (data.phase === "loading" && isDownloadFailure(data.lastError))) return "failed";
  if (data.datasets.every((entry) => entry.state === "done")) return "done";
  if (online === false) return "offline";
  if (data.phase === "stopped" || (data.phase === "loading" && data.lastStop !== null)) return "stopped";
  return "start";
}

/** Where the last download ended: the E10d error, „Przerwij”, else the store counters. */
function stepsReached(data: DataPackData): StepsReached {
  if (isDownloadFailure(data.lastError)) return data.lastError;
  return data.lastStop ?? data;
}

const barOf = (percent: number, tone: SummaryBarTone): SummaryBar => ({ progress: percent / 100, tone });

/** Line over the list, the percent on the right and the package bar under it. */
export function progressSummary(data: DataPackData, variant: PrepareVariant): ProgressSummaryData {
  const total = data.datasets.length;
  if (variant === "downloading") {
    const pct = selectPackagePercent(data);
    const label = data.saving ? p.summary.saving : p.summary.done(selectDoneCount(data), total);
    return {
      label,
      percent: p.summary.percent(pct),
      bar: barOf(pct, "ink"),
      accessibilityLabel: data.saving
        ? p.a11y.summarySaving(pct)
        : p.a11y.summaryDownloading(selectDoneCount(data), total, pct),
    };
  }
  if (variant === "failed" || variant === "stopped") {
    const pct = stepsPercent(stepsReached(data));
    return {
      label: p.summary.stoppedAt(pct),
      percent: null,
      bar: barOf(pct, variant === "failed" ? "error" : "secondary"),
      accessibilityLabel: p.a11y.summaryStoppedAt(pct),
    };
  }
  return { label: p.summary.count(total), percent: null, bar: null, accessibilityLabel: p.a11y.count(total) };
}

/** The one button and the line under it. */
export function prepareAction(data: DataPackData, variant: PrepareVariant): PrepareActionData | null {
  const a = p.action;
  const hasPrevious = data.downloadedAt !== null;
  switch (variant) {
    case "loading":
      return null;
    case "start":
      return { kind: "start", label: a.start, variant: "primary", icon: "download", caption: a.startCaption };
    case "downloading":
      return { kind: "stop", label: a.stop, variant: "secondary", caption: a.stopCaption(hasPrevious) };
    case "stopped":
      return { kind: "start", label: a.start, variant: "primary", icon: "download", caption: a.restartCaption };
    case "failed":
      return { kind: "retry", label: a.retry, variant: "primary", icon: "sync", caption: a.retryCaption(hasPrevious) };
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
  if (variant !== "failed" || !isDownloadFailure(error)) return null;
  const where = error.failedRow === null ? p.savingLocative : p.datasetLocative[error.failedRow];
  const pct = stepsPercent(error);
  const hasPrevious = data.downloadedAt !== null;
  const body =
    error.kind === "network" ? p.banner.network(where, pct, hasPrevious) : p.banner.unknown(where, pct, hasPrevious);
  return { title: p.banner.title, body, accessibilityLabel: p.a11y.banner(p.banner.title, body) };
}

/** E02c card. The package info has one date and no validTo („odjazdy do …” – TODO(#32)). */
export function readyCard(data: DataPackData, variant: PrepareVariant, now: Date): ReadyCardData | null {
  if (variant !== "done") return null;
  const band = p.ready.band(selectDoneCount(data), data.datasets.length);
  const meta = data.downloadedAt === null ? "" : p.ready.meta(whenLabel(data.downloadedAt, now));
  return { band, title: p.ready.title, meta, accessibilityLabel: p.a11y.ready(band, p.ready.title, meta) };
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
    stoppedNotice: variant === "stopped" ? p.stopped(data.downloadedAt !== null) : null,
    ready: readyCard(data, variant, now),
    offline: variant === "offline" ? { eyebrow: p.offline.eyebrow, title: p.offline.title, body: p.offline.body } : null,
    summary: progressSummary(data, variant),
    rows: data.datasets.map((entry) => toDatasetRow(entry, variant, data.downloadedAt, now)),
    action: prepareAction(data, variant),
  };
}

/* ------------------------------------------------------------------ */
/* TalkBack announcements (S02 progress announcements)                  */
/* ------------------------------------------------------------------ */

export interface AnnouncementSnapshot {
  readonly variant: PrepareVariant;
  readonly doneCount: number;
  readonly total: number;
  readonly saving: boolean;
  /** The row being downloaded right now. */
  readonly currentKind: DatasetKind | null;
}

/** Snapshot of the store for announcements. */
export function announcementSnapshot(data: DataPackData, variant: PrepareVariant): AnnouncementSnapshot {
  return {
    variant,
    doneCount: selectDoneCount(data),
    total: data.datasets.length,
    saving: data.saving,
    currentKind: data.datasets.find((entry) => entry.state === "downloading")?.kind ?? null,
  };
}

const datasetDoneText = (kind: DatasetKind, done: number, total: number): string =>
  strings.dataPack.announce.datasetDone(p.dataset[kind], strings.dataPack.datasetGender[kind], done, total);

/**
 * What TalkBack should say between two snapshots (null = nothing): start,
 * each row done („Line-up pobrany. 1 z 4 gotowe.”), saving, stop, all done.
 * No percents. A failure is not announced here: the E10d banner is a live region.
 */
export function prepareAnnouncement(previous: AnnouncementSnapshot | null, next: AnnouncementSnapshot): string | null {
  // First look at the screen: TalkBack reads it on its own.
  if (previous === null) return null;
  const a = strings.dataPack.announce;
  const wasDownloading = previous.variant === "downloading";
  if (next.variant === "done") return wasDownloading ? a.complete : null;
  if (next.variant === "stopped") return wasDownloading ? a.stopped : null;
  if (next.variant !== "downloading") return null;
  // From loading (modal opened mid-download) there is nothing new to say.
  if (!wasDownloading) return previous.variant === "loading" ? null : a.started;

  const parts: string[] = [];
  if (next.doneCount > previous.doneCount) {
    parts.push(
      previous.currentKind === null || next.doneCount - previous.doneCount > 1
        ? p.summary.done(next.doneCount, next.total)
        : datasetDoneText(previous.currentKind, next.doneCount, next.total),
    );
  }
  if (next.saving && !previous.saving) parts.push(a.saving);
  return parts.length === 0 ? null : parts.join(" ");
}
