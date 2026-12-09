/**
 * C10 · CountBadge text, pure – no React.
 * count / queued: nothing for 0 and below, „9+” above max.
 * new: always „Nowe” (uppercase comes from the text style, so the string stays in normal casing).
 * Invalid values (NaN, Infinity, fractions, negatives) never reach the screen.
 */
import { strings } from "@/strings";
import type { CountBadgeTone } from "@/types/components";

export const COUNT_BADGE_DEFAULT_MAX = 9;

function isCount(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

export function countBadgeText(
  value: number,
  tone: CountBadgeTone,
  max: number = COUNT_BADGE_DEFAULT_MAX,
): string | null {
  if (!isCount(value)) return null;
  if (tone === "new") return strings.tabs.badgeNew;
  if (value <= 0) return null;
  const cap = isCount(max) && max > 0 ? max : COUNT_BADGE_DEFAULT_MAX;
  return value > cap ? `${cap}+` : String(value);
}
