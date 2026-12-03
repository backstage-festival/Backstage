/**
 * Pure view mappers for S02 · Przygotuj się (E02a–c, E10d). No React, no stores.
 * Input: the data pack store data, the network state and the clock.
 *
 * Temporary version for the one-transaction package download (EventPackageDownloader):
 * no sizes, percents, time estimates or progress bars. Every place that waits
 * for a design decision is marked TODO(review).
 */
import { formatTime } from "@/components/mappers";
import { type DataPackData, type DatasetEntry, type DatasetKind, selectDoneCount } from "@/store/dataPackStore";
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

export type PrepareVariant = "loading" | "start" | "downloading" | "failed" | "done" | "offline";

export interface DatasetRowData extends Omit<DatasetRowProps, "testID"> {
  readonly key: DatasetKind;
}

export interface ProgressSummaryData {
  /** „Zbiory · 4”, „2 z 4 gotowe”, „Zapisywanie…”, „Nic nie zapisano” */
  readonly label: string;
  readonly accessibilityLabel: string;
}

export type PrepareActionKind = "start" | "retry" | "toPlan" | "arm" | "disarm";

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
  readonly ready: ReadyCardData | null;
  readonly offline: OfflineNotice | null;
  readonly summary: ProgressSummaryData;
  readonly rows: readonly DatasetRowData[];
  /** null while downloading: no abort (TODO(review)); the E02b body says the download goes on. */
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
      return row([p.meta.downloading], [p.a11y.downloading]);
    case "done": {
      if (variant === "downloading" || when === null) return row([p.meta.downloaded], [p.meta.downloaded]);
      const downloaded = p.meta.downloadedAt(when);
      const compact = variant === "done" || variant === "failed";
      return row([compact ? when : downloaded], [downloaded]);
    }
    case "failed":
      // The store puts rows back after a failure; kept for the C13 state.
      return row([p.meta.failed], [p.a11y.failed]);
  }
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */

const isDownloadError = (data: DataPackData): boolean =>
  data.lastError !== null && (data.lastError.kind === "network" || data.lastError.kind === "unknown");

/**
 * Which S02 / E02 / E10 variant to show. Priority: downloading → failed
 * (E10d, also offline and while the list is read again) → done → offline →
 * start. No rows yet = loading.
 */
export function prepareVariant(data: DataPackData, online: boolean | null): PrepareVariant {
  if (data.datasets.length === 0) return "loading";
  if (data.phase === "downloading") return "downloading";
  if (data.phase === "failed" || (data.phase === "loading" && isDownloadError(data))) return "failed";
  if (data.datasets.every((entry) => entry.state === "done")) return "done";
  if (online === false) return "offline";
  return "start";
}

/** Line over the list (TODO(review): no „razem … MB” – the contract has no sizes). */
export function progressSummary(data: DataPackData, variant: PrepareVariant): ProgressSummaryData {
  const total = data.datasets.length;
  if (variant === "downloading") {
    const label = data.saving ? p.summary.saving : p.summary.done(selectDoneCount(data), total);
    return { label, accessibilityLabel: label };
  }
  if (variant === "failed") return { label: p.summary.nothingSaved, accessibilityLabel: p.summary.nothingSaved };
  return { label: p.summary.count(total), accessibilityLabel: p.a11y.count(total) };
}

/** The one button and the line under it; null while downloading (no abort – TODO(review)). */
export function prepareAction(data: DataPackData, variant: PrepareVariant): PrepareActionData | null {
  const a = p.action;
  switch (variant) {
    case "loading":
    case "downloading":
      return null;
    case "start":
      return { kind: "start", label: a.start, variant: "primary", icon: "download", caption: a.startCaption };
    case "failed":
      return {
        kind: "retry",
        label: a.retry,
        variant: "primary",
        icon: "sync",
        caption: a.retryCaption(data.downloadedAt !== null),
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

/** E10d banner (TODO(review): texts); null outside the failed variant. */
export function prepareBanner(data: DataPackData, variant: PrepareVariant): PrepareBanner | null {
  const error = data.lastError;
  if (variant !== "failed" || error === null) return null;
  if (error.kind !== "network" && error.kind !== "unknown") return null;
  const where = error.failedRow === null ? p.savingLocative : p.datasetLocative[error.failedRow];
  const hasPrevious = data.downloadedAt !== null;
  const body = error.kind === "network" ? p.banner.network(where, hasPrevious) : p.banner.unknown(where, hasPrevious);
  return { title: p.banner.title, body, accessibilityLabel: p.a11y.banner(p.banner.title, body) };
}

/**
 * E02c card. The package info has one date and no validTo, so „odjazdy do 4.07”
 * is gone until the package carries the timetable range (TODO(#32)).
 */
export function readyCard(data: DataPackData, variant: PrepareVariant, now: Date): ReadyCardData | null {
  if (variant !== "done") return null;
  const band = p.ready.band(selectDoneCount(data), data.datasets.length);
  const meta = data.downloadedAt === null ? "" : p.ready.meta(whenLabel(data.downloadedAt, now));
  return { band, title: p.ready.title, meta, accessibilityLabel: p.a11y.ready(band, p.ready.title, meta) };
}

const bodyOf = (variant: PrepareVariant): string | null => {
  switch (variant) {
    case "start":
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
    rows: data.datasets.map((entry) => toDatasetRow(entry, variant, data.downloadedAt, now)),
    action: prepareAction(data, variant),  };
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
 * each row done („Line-up pobrany. 1 z 4 gotowe.”), saving, all done. Steps
 * come every few seconds at most, so no throttle. A failure is not announced
 * here: the E10d banner is a live region.
 */
export function prepareAnnouncement(previous: AnnouncementSnapshot | null, next: AnnouncementSnapshot): string | null {
  // First look at the screen: TalkBack reads it on its own.
  if (previous === null) return null;
  const a = strings.dataPack.announce;
  const wasDownloading = previous.variant === "downloading";
  if (next.variant === "done") return wasDownloading ? a.complete : null;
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
