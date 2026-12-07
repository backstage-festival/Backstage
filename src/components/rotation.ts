/**
 * Compass rotation math (C06, board A) shared by the compass components.
 * Pure: no React, no react-native.
 */

/** Any angle → 0 ≤ a < 360. */
export function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/**
 * Next value for the rotation Animated.Value. `current` is unbounded (it keeps
 * turning past 360), `target` is 0–360. Returns current + the shortest turn,
 * so 350° → 10° turns +20°, not −340°.
 */
export function shortestRotation(current: number, target: number): number {
  let delta = normalizeDegrees(target) - normalizeDegrees(current);
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return current + delta;
}

/** Board A: a turn smaller than this is sensor noise – the compass does not move. */
export const MIN_ROTATION_DEG = 2;

/**
 * Board A („Obrót strzałki kompasu”): the next target of a compass rotation.
 * `previousTarget` is the last target (unbounded degrees, never wrapped),
 * `angle` the new reading in any range. The delta takes the shortest way, in
 * (−180, 180]; |delta| < 2° keeps the previous target (no animation).
 * 350 → 10 gives +20 (370), 10 → 350 gives −20 (−10).
 */
export function nextRotationTarget(
  previousTarget: number,
  angle: number,
  minDelta: number = MIN_ROTATION_DEG,
): number {
  const next = shortestRotation(previousTarget, angle);
  return Math.abs(next - previousTarget) < minDelta ? previousTarget : next;
}
