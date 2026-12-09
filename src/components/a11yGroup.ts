/**
 * Props for a View that is one TalkBack / VoiceOver stop but not a control
 * (a label read as a whole: status, card text, gauge, compass). Spread
 * `A11Y_GROUP` instead of writing `accessible` – the one place to change it.
 *
 * Always `accessible`. Known limit (RN 0.86, Android): `accessible` also makes
 * the View keyboard-focusable (ReactViewManager.setAccessible → isFocusable),
 * so keyboard / switch access stops on it without a C09 ring, and
 * `focusable={false}` does not undo it (setFocusable(false) keeps
 * focusability „for accessibility reasons”). `screenReaderFocusable` was tried
 * instead and did not group on the phone: touching a text inside read the text,
 * not the group label. TalkBack wins.
 */
export interface A11yGroupProps {
  readonly accessible: true;
}

export function a11yGroupProps(): A11yGroupProps {
  return { accessible: true };
}

/** Spread on a non-interactive View instead of `accessible`. */
export const A11Y_GROUP: A11yGroupProps = a11yGroupProps();
