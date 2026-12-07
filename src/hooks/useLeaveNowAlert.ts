import { useEffect, useState } from "react";

import { formatTime, leaveNowModeOf } from "@/components/mappers";
import { container } from "@/di/container";
import { useScheduleStore, useSettingsStore } from "@/store";
import { strings } from "@/strings";
import type { LeaveNowAlertProps } from "@/types/components";
import type { LeaveTimeAlert } from "@/use-cases/CalculateLeaveTimeUseCase";

import { useSession } from "./useSession";

export type LeaveNowAlertData = Omit<
  LeaveNowAlertProps,
  "onGuide" | "onSnooze" | "onMute" | "testID"
>;

type AlertSettings = Pick<LeaveNowAlertData, "mode" | "snoozeMinutes">;

const MINUTE_MS = 60_000;
/** C02: the alert shows up to 15 min before leaving (longest lead time in settings). */
const ALERT_WINDOW_MIN = 15;

/**
 * Data for the „Wyjdź teraz” slot above the Plan filters, or null when
 * there is nothing to leave for. CalculateLeaveTimeUseCase (#22) picks the
 * next planned concert and measures the distance from GPS; it runs again on
 * every `now` tick (30 s) and whenever the plan changes.
 */
export function useLeaveNowAlert(now: Date): LeaveNowAlertData | null {
  const { userId, eventId } = useSession();
  const plannedIds = useScheduleStore((state) => state.plannedIds);
  const alertSetting = useSettingsStore((state) => state.leaveNowAlerts);
  const snoozeMinutes = useSettingsStore((state) => state.snoozeMinutes);
  const [next, setNext] = useState<LeaveTimeAlert | null>(null);
  const nowMs = now.getTime();

  useEffect(() => {
    let active = true;
    container.useCases.calculateLeaveTime
      .execute({ userId, eventId })
      .then((result) => {
        if (active) setNext(result);
      })
      // No GPS, no stage or no plan: no alert – the Plan works without it.
      .catch(() => {
        if (active) setNext(null);
      });
    return () => {
      active = false;
    };
  }, [userId, eventId, plannedIds, nowMs]);

  return leaveNowAlertFor(next, now, {
    mode: leaveNowModeOf(alertSetting),
    snoozeMinutes,
  });
}

/** Pure part of the hook: the alert for the next concert, if it starts within 15 min. */
export function leaveNowAlertFor(
  next: Pick<LeaveTimeAlert, "concert" | "stage" | "distanceMeters"> | null,
  now: Date,
  settings: AlertSettings,
): LeaveNowAlertData | null {
  if (next === null) return null;

  const minutes = Math.ceil(
    (Date.parse(next.concert.startsAt) - now.getTime()) / MINUTE_MS,
  );
  if (minutes <= 0 || minutes > ALERT_WINDOW_MIN) return null;

  return leaveNowAlertData(
    next.concert.artist,
    next.stage.name,
    next.concert.startsAt,
    minutes,
    Math.round(next.distanceMeters),
    settings,
  );
}

/** Shared by the Plan slot and the S10 live preview. */
export function leaveNowAlertData(
  artist: string,
  stageName: string,
  startsAt: string,
  minutes: number,
  distanceMeters: number,
  settings: AlertSettings,
): LeaveNowAlertData {
  return {
    kind: "stage",
    eyebrow: strings.leaveNow.eyebrow(minutes, stageName),
    meta: strings.leaveNow.meta(artist, formatTime(startsAt), distanceMeters),
    announcement: strings.leaveNow.a11y.announce(
      artist,
      stageName,
      minutes,
      distanceMeters,
    ),
    mode: settings.mode,
    snoozeMinutes: settings.snoozeMinutes,
    // C02: „Za 5 min” is disabled with less than 5 min left – generalised to the S10 snooze length.
    canSnooze: minutes >= settings.snoozeMinutes,
  };
}
