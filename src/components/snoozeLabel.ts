/**
 * C02 snooze button label, pure – no React.
 *
 * 100 %: „Za N min” (shares the row with „Prowadź”). 150 %: „Przypomnij za N min”
 * (one column, fits). 200 %: „Za N min” again – C09 draws the full label, but at
 * 32 px it is 254 dp („15 min”: 266) against 246 dp of room on a 360 dp phone
 * (alert 328 − C02 padding 38 + 12 − margin 4 − frame 2 × 2 − C09 padding 2 × 12),
 * so „MIN” would wrap. TalkBack always reads the full a11y label.
 */
import { strings } from "@/strings";
import type { TextLevel } from "@/theme/theme";

export function snoozeLabel(level: TextLevel, minutes: number): string {
  return level === 1 ? strings.leaveNow.snoozeLong(minutes) : strings.leaveNow.snooze(minutes);
}
