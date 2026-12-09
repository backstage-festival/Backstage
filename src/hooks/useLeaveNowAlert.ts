import { useEffect, useState } from "react";

import { formatTime, leaveNowModeOf } from "@/components/mappers";
import { container } from "@/di/container";
import { useScheduleStore, useSettingsStore } from "@/store";
import { strings } from "@/strings";
import type { LeaveNowAlertProps } from "@/types/components";
import type { LeaveTimeAlert } from "@/use-cases/CalculateLeaveTimeUseCase";

import { leaveNowTextLabel } from "./leaveNowText";
import { useSession } from "./useSession";

export type LeaveNowAlertData = Omit<
  LeaveNowAlertProps,
  "onGuide" | "onSnooze" | "onMute" | "testID"
>;

type AlertSettings = Pick<LeaveNowAlertData, "mode" | "snoozeMinutes">;

/** C02: the alert shows up to 15 min before the leave time. */
const ALERT_WINDOW_SECONDS = 15 * 60;

/**
 * Data for the „Wyjdź teraz” slot above the Plan filters, or null when
 * there is nothing to leave for yet. CalculateLeaveTimeUseCase (#22) picks the
 * next planned concert from SQLite and asks GPS only within 90 min of its start;
 * it runs again on every `now` tick (30 s) and whenever the plan changes.
 */
export function useLeaveNowAlert(now: Date): LeaveNowAlertData | null {
  const { userId, eventId } = useSession();
  const plannedIds = useScheduleStore((state) => state.plannedIds);
  const alertSetting = useSettingsStore((state) => state.leaveNowAlerts);
  const snoozeMinutes = useSettingsStore((state) => state.snoozeMinutes);
  const [next, setNext] = useState<LeaveTimeAlert | null>(null);
  const nowMs = now.getTime();

  // Ask once per Plan visit. A refusal is fine: the alert then has no distance.
  useEffect(() => {
    container.services.location.requestPermissions().catch(() => false);
  }, []);

  useEffect(() => {
    let active = true;
    container.useCases.calculateLeaveTime
      .execute({ userId, eventId })
      .then((result) => {
        if (active) setNext(result);
      })
      // No plan, no stage or an unreadable date: no alert – the Plan works without it.
      .catch(() => {
        if (active) setNext(null);
      });
    return () => {
      active = false;
    };
  }, [userId, eventId, plannedIds, nowMs]);

  return leaveNowAlertFor(next, {
    mode: leaveNowModeOf(alertSetting),
    snoozeMinutes,
  });
}

/**
 * Pure part of the hook: the alert while the leave time is at most 15 min
 * away, counted in minutes until leaving. Gone once it is too late to make it.
 */
export function leaveNowAlertFor(
  next: Pick<
    LeaveTimeAlert,
    "concert" | "stage" | "distanceMeters" | "status" | "secondsUntilLeave"
  > | null,
  settings: AlertSettings,
): LeaveNowAlertData | null {
  if (next === null || next.status === "too_late") return null;
  if (next.secondsUntilLeave > ALERT_WINDOW_SECONDS) return null;

  return leaveNowAlertData(
    next.concert.artist,
    next.stage.name,
    next.concert.startsAt,
    Math.ceil(next.secondsUntilLeave / 60),
    next.distanceMeters === null ? null : Math.round(next.distanceMeters),
    settings,
  );
}

/** Shared by the Plan slot and the S10 live preview. `minutes` = until leaving. */
export function leaveNowAlertData(
  artist: string,
  stageName: string,
  startsAt: string,
  minutes: number,
  distanceMeters: number | null,
  settings: AlertSettings,
): LeaveNowAlertData {
  return {
    kind: "stage",
    eyebrow: strings.leaveNow.eyebrow(minutes, stageName),
    meta: strings.leaveNow.meta(artist, formatTime(startsAt), distanceMeters),
    announcement: strings.leaveNow.a11y.announce(artist, stageName, minutes, distanceMeters),
    textLabel: leaveNowTextLabel({
      minutes,
      stageName,
      artist,
      time: formatTime(startsAt),
      distanceM: distanceMeters,
      mode: settings.mode,
    }),
    mode: settings.mode,
    snoozeMinutes: settings.snoozeMinutes,
    // C02: „Za 5 min” is disabled with less than 5 min left – generalised to the S10 snooze length.
    canSnooze: minutes >= settings.snoozeMinutes,
  };
}
