/**
 * Inert controls: real components drawn as a picture (S10 „Podgląd na żywo”).
 * Their Pressables must be neither Tab nor TalkBack stops.
 *
 * Android: Pressable sets `accessible` (→ isFocusable = true) and
 * `focusable={false}` alone does not undo it (ReactViewManager.setFocusable
 * skips setFocusable(false)). `accessible={false}` clears isFocusable, and
 * `focusable={false}` drops the click listener – together the view leaves the
 * keyboard order. TalkBack is handled by the preview's
 * importantForAccessibility="no-hide-descendants".
 */
import { createContext, useContext } from "react";

export const InertContext = createContext(false);

export const useInert = (): boolean => useContext(InertContext);

export interface InertPressableProps {
  readonly accessible: false;
  readonly focusable: false;
}

const INERT: InertPressableProps = { accessible: false, focusable: false };

/** Spread last on a Pressable: null when the control is live. */
export function inertPressableProps(inert: boolean): InertPressableProps | null {
  return inert ? INERT : null;
}
