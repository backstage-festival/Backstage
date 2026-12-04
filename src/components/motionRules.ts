/**
 * Pure motion rules (board A, H05): no React, no react-native, so they are
 * unit-tested without rendering.
 */
import type { LeaveNowAlertMode } from "@/types/components";

/**
 * C02 („Wibracja”): one short double buzz when the alert appears, never looped.
 * Android pattern: wait 0, buzz 200 ms, pause 120 ms, buzz 200 ms.
 */
export const LEAVE_NOW_VIBRATION_PATTERN: readonly number[] = [0, 200, 120, 200];

export interface LeaveNowVibrationInput {
  /** Effective reduced motion (app setting over the system one). */
  readonly reduceMotion: boolean;
  readonly mode: LeaveNowAlertMode;
  /** S10 live preview never vibrates. */
  readonly preview: boolean;
  /** This alert already vibrated once. */
  readonly alreadyVibrated: boolean;
}

/**
 * Board A („Ograniczony ruch”): without the pulse the alert gets the static
 * double frame and one vibration when it appears. Only once per alert, only
 * with reduced motion, never for a muted alert or in the S10 preview.
 */
export function shouldVibrateOnAppear({ reduceMotion, mode, preview, alreadyVibrated }: LeaveNowVibrationInput): boolean {
  return reduceMotion && mode !== "muted" && !preview && !alreadyVibrated;
}

/**
 * H05 / board A: screen transitions are „none” under reduced motion,
 * otherwise the route's own animation.
 */
export function screenAnimation<T extends string>(reduced: boolean, normal: T): T | "none" {
  return reduced ? "none" : normal;
}
