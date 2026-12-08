/**
 * C02: the alert texts as one TalkBack stop – pure, no React.
 * Full sentences in the visible order: nadtytuł → „Tylko wibracja” tag →
 * tytuł → szczegóły. The buttons stay separate stops after it.
 */
import { strings } from "@/strings";
import type { LeaveNowAlertMode } from "@/types/components";

export interface LeaveNowTextInput {
  readonly minutes: number;
  readonly stageName: string;
  readonly artist: string;
  /** „20:15”. */
  readonly time: string;
  /** null: no GPS fix – the alert is shown without a distance (#85). */
  readonly distanceM: number | null;
  readonly mode: LeaveNowAlertMode;
}

export function leaveNowTextLabel({ minutes, stageName, artist, time, distanceM, mode }: LeaveNowTextInput): string {
  const t = strings.leaveNow.a11y.text;
  return [
    t.eyebrow(minutes, stageName),
    mode === "vibrationOnly" ? t.vibrationOnly : null,
    t.title,
    t.meta(artist, time, distanceM),
  ]
    .filter((part): part is string => part !== null)
    .join(" ");
}
