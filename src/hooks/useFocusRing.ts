import { useCallback, useState } from "react";

export interface FocusRingState {
  readonly focused: boolean;
  readonly onFocus: () => void;
  readonly onBlur: () => void;
}

/**
 * C09: focus state for FocusRing. Pressable is focusable by default
 * (Pressable.js: focusable !== false) and Android sends onFocus / onBlur for
 * keyboard, D-pad and switch-access focus only – a touch does not focus a
 * Pressable (focusableInTouchMode is off), so the ring never shows on a tap.
 * TalkBack's accessibility focus is a separate thing and draws its own frame.
 */
export function useFocusRing(): FocusRingState {
  const [focused, setFocused] = useState(false);
  const onFocus = useCallback(() => setFocused(true), []);
  const onBlur = useCallback(() => setFocused(false), []);
  return { focused, onFocus, onBlur };
}
