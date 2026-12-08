/**
 * X-Stan: whole-screen status from a store's loadStatus and what is in RAM.
 * Pure – no React, no stores. Shared rule: data on screen always wins, so a
 * failed reload with data already read keeps showing the data, and a read
 * error is never shown as „no data” or „not found”.
 */
import type { LoadStatus } from "@/store/optimistic";

/** Base status of a screen fed by one list. */
export type DataStatus = "loading" | "error" | "empty" | "ready";

export const isLoadPending = (loadStatus: LoadStatus): boolean => loadStatus === "idle" || loadStatus === "loading";

/** Without data: skeleton while reading, error after a failed read, empty after a good one. */
export function dataStatusOf(loadStatus: LoadStatus, hasData: boolean): DataStatus {
  if (hasData) return "ready";
  if (isLoadPending(loadStatus)) return "loading";
  return loadStatus === "error" ? "error" : "empty";
}

/* ------------------------------------------------------------------ */
/* S04 Plan                                                             */
/* ------------------------------------------------------------------ */

/** loadError: the line-up could not be read („Ponów”); noLineup: it was read and is empty („Przygotuj się”). */
export type PlanStatus = "loading" | "loadError" | "noLineup" | "ready";

export function planStatusOf(loadStatus: LoadStatus, concertCount: number): PlanStatus {
  const status = dataStatusOf(loadStatus, concertCount > 0);
  if (status === "error") return "loadError";
  if (status === "empty") return "noLineup";
  return status;
}

/* ------------------------------------------------------------------ */
/* S05 Karta koncertu · 07b Prowadzenie – one item looked up by id     */
/* ------------------------------------------------------------------ */

export type LookupStatus = "loading" | "loadError" | "notFound" | "ready";

export interface LookupInput {
  /** Route param; null = no id in the link. */
  readonly id: string | null;
  /** The item is in the store (RAM). */
  readonly found: boolean;
  readonly loadStatus: LoadStatus;
}

/**
 * notFound only when the read succeeded and the id is not there (or there is
 * no id at all). A failed read without the item is a read error: the item may
 * exist, we just could not read it.
 */
export function lookupStatusOf({ id, found, loadStatus }: LookupInput): LookupStatus {
  if (id === null) return "notFound";
  if (found) return "ready";
  if (isLoadPending(loadStatus)) return "loading";
  return loadStatus === "error" ? "loadError" : "notFound";
}

/* ------------------------------------------------------------------ */
/* 07b Prowadzenie                                                      */
/* ------------------------------------------------------------------ */

export type GuideStatus = LookupStatus | "noPermission";

export interface GuideStatusInput extends LookupInput {
  readonly permissionDenied: boolean;
}

/** The place first (nothing to guide to otherwise), then the location permission. */
export function guideStatusOf({ permissionDenied, ...lookup }: GuideStatusInput): GuideStatus {
  const status = lookupStatusOf(lookup);
  return status === "ready" && permissionDenied ? "noPermission" : status;
}

/* ------------------------------------------------------------------ */
/* S06 Ekipa                                                            */
/* ------------------------------------------------------------------ */

export type CrewStatus = DataStatus;

export const crewStatusOf = (loadStatus: LoadStatus, messageCount: number): CrewStatus =>
  dataStatusOf(loadStatus, messageCount > 0);

/* ------------------------------------------------------------------ */
/* S07 Namiot                                                           */
/* ------------------------------------------------------------------ */

export type TentStatus = "loading" | "noLocation" | "loadError" | "empty" | "ready";

export interface TentStatusInput {
  readonly loadStatus: LoadStatus;
  readonly placeCount: number;
  /** placesStore lastError: the first save failed for lack of GPS. */
  readonly noLocation: boolean;
}

/** With places on the list every error is a note above it, not a whole-screen state. */
export function tentStatusOf({ loadStatus, placeCount, noLocation }: TentStatusInput): TentStatus {
  if (placeCount > 0) return "ready";
  if (isLoadPending(loadStatus)) return "loading";
  if (noLocation) return "noLocation";
  return loadStatus === "error" ? "loadError" : "empty";
}

/* ------------------------------------------------------------------ */
/* S08 Powrót                                                           */
/* ------------------------------------------------------------------ */

export type ReturnStatus = "loading" | "error" | "noData" | "noStopsNearby" | "nothingLeft" | "ready";

export interface ReturnStatusInput {
  readonly loadStatus: LoadStatus;
  readonly stopCount: number;
  /** Stops that have any timetable at all. */
  readonly timetableCount: number;
  /** Departures still ahead (list rows). */
  readonly rowCount: number;
  /** Is the event package on the phone (packageOnPhoneOf); null = not known yet. */
  readonly packageOnPhone: boolean | null;
}

/**
 * From lineupStore: the package writes the event row with its downloadedAt.
 * null while the line-up is still being read – the answer is not known yet.
 */
export function packageOnPhoneOf(lineupStatus: LoadStatus, downloadedAt: string | null): boolean | null {
  if (downloadedAt !== null) return true;
  return isLoadPending(lineupStatus) ? null : false;
}

/**
 * No stops found means two things since #85 (GetNearbyStops looks 500 m around
 * the real GPS): no package on the phone (noData → „Przygotuj się”), or a
 * package without a stop near you (noStopsNearby → the map).
 */
export function returnStatusOf({
  loadStatus,
  stopCount,
  timetableCount,
  rowCount,
  packageOnPhone,
}: ReturnStatusInput): ReturnStatus {
  if (stopCount === 0) {
    if (isLoadPending(loadStatus)) return "loading";
    if (loadStatus === "error") return "error";
    if (packageOnPhone === null) return "loading";
    return packageOnPhone ? "noStopsNearby" : "noData";
  }
  if (rowCount > 0) return "ready";
  return timetableCount === 0 ? "noData" : "nothingLeft";
}
