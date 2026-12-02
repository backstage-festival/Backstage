import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo } from "react";
import { AccessibilityInfo } from "react-native";

import type { BadgeCode } from "@/domain/entities/Badge";
import type { LoadStatus } from "@/store/optimistic";
import { useBadgesStore, useLineupStore } from "@/store";

import {
  type BadgeItemData,
  type BadgesHeader,
  badgesHeader,
  buildBadgeItems,
  buildCheckInRows,
  type CheckInRowData,
  checkInsHeader,
  newBadgesAnnouncement,
} from "./badgeRows";
import { useSession } from "./useSession";

/* ------------------------------------------------------------------ */
/* Screen state (pure)                                                  */
/* ------------------------------------------------------------------ */

export type BadgesScreenStatus = "loading" | "error" | "empty" | "ready";

export interface BadgesScreenStateInput {
  readonly loadStatus: LoadStatus;
  readonly badgeCount: number;
  readonly earnedCount: number;
  readonly checkInRowCount: number;
}

/**
 * X-Stan for S09. Data on screen always wins: while reloading on focus and
 * after a failed reload the last badges stay (S09 „Błąd: nie dotyczy –
 * dane lokalne”). Without data: skeleton while loading, error with „Ponów”.
 * Empty = nothing earned and no check-in to list.
 */
export function badgesScreenState({
  loadStatus,
  badgeCount,
  earnedCount,
  checkInRowCount,
}: BadgesScreenStateInput): BadgesScreenStatus {
  if (badgeCount === 0) {
    if (loadStatus === "idle" || loadStatus === "loading") return "loading";
    if (loadStatus === "error") return "error";
    return "empty";
  }
  return earnedCount === 0 && checkInRowCount === 0 ? "empty" : "ready";
}

/* ------------------------------------------------------------------ */
/* Hook                                                                 */
/* ------------------------------------------------------------------ */

/** newCodes sets already announced – a remount with the old set from the store stays quiet. */
const announcedSets = new WeakSet<ReadonlySet<BadgeCode>>();

/** One announcement per successful load that earned something (see newBadgesAnnouncement). */
function useNewBadgeAnnouncement(newCodes: ReadonlySet<BadgeCode>): void {
  useEffect(() => {
    if (announcedSets.has(newCodes)) return;
    announcedSets.add(newCodes);
    const message = newBadgesAnnouncement(newCodes);
    if (message !== null) AccessibilityInfo.announceForAccessibility(message);
  }, [newCodes]);
}

const goToPrepare = (): void => {
  router.push("/prepare");
};

export interface BadgesScreen {
  readonly status: BadgesScreenStatus;
  readonly items: readonly BadgeItemData[];
  readonly header: BadgesHeader;
  readonly eventName: string | null;
  readonly rows: readonly CheckInRowData[];
  /** „Koncerty z check-inem · 2” – counts the rows shown. */
  readonly rowsHeader: string;
  readonly retry: () => void;
  readonly prepare: () => void;
}

/**
 * The only place S09 reads stores. Badges are recomputed on every focus
 * (GetBadges runs again), so a new check-in or event package shows up
 * without a restart. The line-up is loaded by the tabs layout, which stays
 * mounted under this stack screen.
 */
export function useBadgesScreen(): BadgesScreen {
  const { userId } = useSession();

  // Separate selectors: each returns a stored reference, never a new object.
  const badges = useBadgesStore((state) => state.badges);
  const checkIns = useBadgesStore((state) => state.checkIns);
  const newCodes = useBadgesStore((state) => state.newCodes);
  const loadStatus = useBadgesStore((state) => state.loadStatus);
  const load = useBadgesStore((state) => state.load);
  const event = useLineupStore((state) => state.event);
  const concerts = useLineupStore((state) => state.concerts);
  const stages = useLineupStore((state) => state.stages);

  useFocusEffect(
    useCallback(() => {
      void load(userId);
    }, [load, userId]),
  );
  useNewBadgeAnnouncement(newCodes);

  const eventName = event?.name ?? null;
  const items = useMemo(() => buildBadgeItems(badges, event, newCodes), [badges, event, newCodes]);
  const header = useMemo(() => badgesHeader(badges, eventName), [badges, eventName]);
  const rows = useMemo(() => buildCheckInRows(checkIns, concerts, stages), [checkIns, concerts, stages]);
  const rowsHeader = useMemo(() => checkInsHeader(rows), [rows]);
  const earnedCount = useMemo(() => badges.filter((badge) => badge.earned).length, [badges]);

  const retry = useCallback(() => {
    void load(userId);
  }, [load, userId]);

  const status = badgesScreenState({
    loadStatus,
    badgeCount: badges.length,
    earnedCount,
    checkInRowCount: rows.length,
  });

  return { status, items, header, eventName, rows, rowsHeader, retry, prepare: goToPrepare };
}
