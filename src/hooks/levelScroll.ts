/**
 * Pure rule for the lists that keep their scroll position across a text-size
 * change (Plan, Powrót stay mounted under the tabs). No React.
 *
 * After 100 → 200 % (or back) the old offset points at different content, and
 * when the new content is shorter, past its end: the list shows nothing until
 * the first touch. The list goes back to the top instead.
 */
import type { TextLevel } from "@/theme/theme";

/** The level the list last rendered at; null before its first render. */
export type SeenLevel = TextLevel | null;

/** True when the text level changed since the last render – never on the first one. */
export function shouldScrollToTop(previous: SeenLevel, level: TextLevel): boolean {
  return previous !== null && previous !== level;
}

/** scrollToOffset parameters: the top, without animation (the content was just re-laid out). */
export const TOP_OF_LIST = { offset: 0, animated: false } as const;
