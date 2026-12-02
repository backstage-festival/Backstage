/**
 * Pure view mappers for S09 (Odznaki): badge tiles (C07), check-in rows and
 * the header counter. No React, no stores – the screen (part C) feeds them
 * from badgesStore and lineupStore.
 */
import { formatTime, stageIdOf } from "@/components/mappers";
import { stageNumber } from "@/components/PerformanceCard";
import type { Badge, BadgeCode } from "@/domain/entities/Badge";
import type { Concert, FestivalEvent, Stage } from "@/domain/entities/Event";
import type { CheckIn } from "@/domain/entities/Schedule";
import { strings } from "@/strings";
import type { BadgeItemProps, BadgeState, CheckInRowProps, IconName } from "@/types/components";

import { dayKeyOf, dayLabel, stageCodesOf } from "./planRows";

const b = strings.badgesScreen;

/* ------------------------------------------------------------------ */
/* Badge metadata                                                       */
/* ------------------------------------------------------------------ */

export interface BadgeMeta {
  /** May contain a soft hyphen (U+00AD) – visible name only. */
  readonly name: string;
  readonly icon: IconName;
  /** Tile text while not earned when progress is not shown (night_owl, prepared). */
  readonly condition: string | null;
  readonly conditionA11y: string | null;
  /** Unit for „2/3 sceny”; null = the tile shows the condition instead. */
  readonly unit: ((goal: number) => string) | null;
}

/**
 * Record over BadgeCode: a new code from the domain fails typecheck here.
 * Key order = tile order of the badges not earned yet.
 */
export const BADGE_META: Readonly<Record<BadgeCode, BadgeMeta>> = {
  prepared: {
    name: b.name.prepared,
    icon: "download",
    condition: b.condition.prepared,
    conditionA11y: b.conditionA11y.prepared,
    unit: null,
  },
  three_stages: {
    name: b.name.three_stages,
    icon: "stage",
    condition: null,
    conditionA11y: null,
    unit: b.stagesUnit,
  },
  night_owl: {
    name: b.name.night_owl,
    icon: "moon",
    condition: b.condition.night_owl,
    conditionA11y: b.conditionA11y.night_owl,
    unit: null,
  },
  all_three_days: {
    name: b.name.all_three_days,
    icon: "calendar",
    condition: null,
    conditionA11y: null,
    unit: b.daysUnit,
  },
};

const BADGE_ORDER = Object.keys(BADGE_META) as readonly BadgeCode[];

/** Name for TalkBack and announcements: without the soft hyphen. */
export function spokenBadgeName(code: BadgeCode): string {
  return BADGE_META[code].name.replace(/\u00AD/g, "");
}

/* ------------------------------------------------------------------ */
/* Dates                                                                */
/* ------------------------------------------------------------------ */

function parse(iso: string): number | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/** „2027-07-02” → parts and UTC weekday index; null for a broken key. */
function dayParts(dayKey: string): { day: number; month: number; weekday: number } | null {
  const [year, month, day] = dayKey.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) return null;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return Number.isNaN(weekday) ? null : { day, month, weekday };
}

/** ISO → „Pt 19:58” (Europe/Warsaw). Invalid → what formatTime gives („–”). */
export function shortDayTime(iso: string): string {
  if (parse(iso) === null) return formatTime(iso);
  const parts = dayParts(dayKeyOf(iso));
  const weekday = parts === null ? undefined : strings.planScreen.weekdays[parts.weekday];
  return weekday === undefined ? formatTime(iso) : b.dayTime(weekday, formatTime(iso));
}

/** ISO → „piątek 19:58”; null for an invalid date. */
export function spokenDayTime(iso: string): string | null {
  if (parse(iso) === null) return null;
  const parts = dayParts(dayKeyOf(iso));
  const weekday = parts === null ? undefined : b.a11y.weekdays[parts.weekday];
  return weekday === undefined ? null : b.a11y.dayTime(weekday, formatTime(iso));
}

/** ISO → „czwartek 1 lipca”; null for an invalid date. */
export function spokenDate(iso: string): string | null {
  if (parse(iso) === null) return null;
  const parts = dayParts(dayKeyOf(iso));
  if (parts === null) return null;
  const weekday = b.a11y.weekdays[parts.weekday];
  const month = b.a11y.months[parts.month - 1];
  return weekday === undefined || month === undefined ? null : b.a11y.date(weekday, parts.day, month);
}

/* ------------------------------------------------------------------ */
/* Badge tiles (C07)                                                    */
/* ------------------------------------------------------------------ */

export function badgeStateOf(badge: Pick<Badge, "earned" | "progress">): BadgeState {
  if (badge.earned) return "earned";
  return badge.progress > 0 ? "inProgress" : "locked";
}

/**
 * Earned before the festival started → the date alone („Czw 1.07”); at or
 * after the start, or with no event → weekday and time („Pt 19:58”).
 */
function earnedWhen(
  earnedAt: string | null,
  event: Pick<FestivalEvent, "startsAt"> | null,
): { detail: string; spoken: string | null } {
  if (earnedAt === null) return { detail: formatTime(""), spoken: null };
  const at = parse(earnedAt);
  if (at === null) return { detail: formatTime(earnedAt), spoken: null };
  const startsAt = event === null ? null : parse(event.startsAt);
  if (startsAt !== null && at < startsAt) {
    return { detail: dayLabel(dayKeyOf(earnedAt)), spoken: spokenDate(earnedAt) };
  }
  return { detail: shortDayTime(earnedAt), spoken: spokenDayTime(earnedAt) };
}

export type BadgeItemData = Omit<BadgeItemProps, "testID">;

export interface BadgeItemOptions {
  readonly event: Pick<FestivalEvent, "startsAt"> | null;
  readonly isNew: boolean;
}

export function toBadgeItemProps(badge: Badge, { event, isNew }: BadgeItemOptions): BadgeItemData {
  const meta = BADGE_META[badge.code];
  const name = spokenBadgeName(badge.code);
  const state = badgeStateOf(badge);
  const progress = { done: badge.progress, total: badge.goal };

  if (state === "earned") {
    const when = earnedWhen(badge.earnedAt, event);
    const label = b.a11y.earned(name, when.spoken);
    return {
      name: meta.name,
      state,
      detail: when.detail,
      progress,
      isNew,
      icon: meta.icon,
      accessibilityLabel: isNew ? b.a11y.withNew(label) : label,
    };
  }

  const unit = meta.unit === null ? null : meta.unit(badge.goal);
  const detail = unit === null ? (meta.condition ?? "") : b.progress(badge.progress, badge.goal, unit);
  return {
    name: meta.name,
    state,
    detail,
    progress,
    isNew: false,
    icon: meta.icon,
    accessibilityLabel: b.a11y.notEarned(name, unit === null ? meta.conditionA11y : null, badge.progress, badge.goal, unit),
  };
}

/** Earned first (oldest earnedAt first, invalid dates last), then the rest in BADGE_META order. */
export function sortBadges(badges: readonly Badge[]): readonly Badge[] {
  const rank = (badge: Badge): readonly [number, number] => {
    if (!badge.earned) return [2, BADGE_ORDER.indexOf(badge.code)];
    const at = badge.earnedAt === null ? null : parse(badge.earnedAt);
    return at === null ? [1, BADGE_ORDER.indexOf(badge.code)] : [0, at];
  };
  return badges
    .map((badge) => ({ badge, key: rank(badge) }))
    .sort((x, y) => x.key[0] - y.key[0] || x.key[1] - y.key[1])
    .map(({ badge }) => badge);
}

export function buildBadgeItems(
  badges: readonly Badge[],
  event: Pick<FestivalEvent, "startsAt"> | null,
  newCodes: ReadonlySet<BadgeCode>,
): readonly BadgeItemData[] {
  return sortBadges(badges).map((badge) => toBadgeItemProps(badge, { event, isNew: newCodes.has(badge.code) }));
}

/** For announceForAccessibility after a new badge (part C): „Nowa odznaka: Pierwszy check-in”. */
export function newBadgeAnnouncement(code: BadgeCode): string {
  return b.a11y.newBadge(spokenBadgeName(code));
}

/**
 * One announcement for all badges earned in a load: TalkBack interrupts an
 * announcement with the next one, so separate calls would cut off all but
 * the last. Codes in tile order; null when there is nothing new.
 */
export function newBadgesAnnouncement(codes: ReadonlySet<BadgeCode>): string | null {
  const ordered = BADGE_ORDER.filter((code) => codes.has(code));
  const [first] = ordered;
  if (first === undefined) return null;
  return ordered.length === 1 ? newBadgeAnnouncement(first) : b.screenA11y.newBadges(ordered.map(spokenBadgeName));
}

/* ------------------------------------------------------------------ */
/* Header                                                               */
/* ------------------------------------------------------------------ */

export interface BadgesHeader {
  /** „3 z 6” */
  readonly counter: string;
  /** „Odznaki. 3 z 6, Stocznia Sound” (TalkBack adds „nagłówek” from the role). */
  readonly accessibilityLabel: string;
}

/** No event (line-up not on the phone) → the label ends after the counter. */
export function badgesHeader(badges: readonly Pick<Badge, "earned">[], eventName: string | null): BadgesHeader {
  const earned = badges.filter((badge) => badge.earned).length;
  const counter = b.counter(earned, badges.length);
  return { counter, accessibilityLabel: b.a11y.header(counter, eventName) };
}

/* ------------------------------------------------------------------ */
/* Check-in rows                                                        */
/* ------------------------------------------------------------------ */

export type CheckInRowData = Omit<CheckInRowProps, "testID"> & { readonly key: string };

/**
 * badgesStore.checkIns (already newest first) + the line-up. The time is the
 * check-in's createdAt, not the concert start. A check-in of a concert missing
 * from the line-up is skipped; a missing stage leaves only the time.
 */
export function buildCheckInRows(
  checkIns: readonly CheckIn[],
  concerts: readonly Concert[],
  stages: readonly Stage[],
): readonly CheckInRowData[] {
  const concertById = new Map(concerts.map((concert) => [concert.id, concert]));
  const stageById = new Map(stages.map((stage) => [stage.id, stage]));
  const stageCodes = stageCodesOf(stages);
  const rows: CheckInRowData[] = [];

  for (const checkIn of checkIns) {
    const concert = concertById.get(checkIn.concertId);
    if (concert === undefined) continue;
    const stage = stageById.get(concert.stageId);
    const when = shortDayTime(checkIn.createdAt);
    const spokenWhen = spokenDayTime(checkIn.createdAt);
    const stageNo = stage === undefined ? null : stageNumber(stageIdOf(stage, stageCodes));

    rows.push({
      key: checkIn.id,
      title: concert.artist,
      meta:
        stage === undefined || stageNo === null
          ? when
          : b.stageMeta(strings.plan.stageCode(stageNo), stage.name, when),
      // TODO(#47): passSerial from planRows after #47 is merged
      serial: undefined,
      accessibilityLabel: b.a11y.checkIn(
        concert.artist,
        stage === undefined || stageNo === null ? null : b.a11y.stage(stageNo, stage.name),
        spokenWhen,
      ),
    });
  }
  return rows;
}

/** „Koncerty z check-inem · 2” – counts the rows actually shown. */
export function checkInsHeader(rows: readonly unknown[]): string {
  return b.checkInsHeader(rows.length);
}
