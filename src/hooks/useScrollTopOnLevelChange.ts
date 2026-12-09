import { useEffect, useRef, type RefObject } from "react";

import { useTheme } from "@/theme/ThemeProvider";
import type { TextLevel } from "@/theme/theme";

import { shouldScrollToTop, TOP_OF_LIST } from "./levelScroll";

/** What the hook needs from FlatList / ScrollView-like lists. */
export interface OffsetScrollable {
  scrollToOffset(params: { offset: number; animated?: boolean | null }): void;
}

/**
 * Ref for a list that jumps to the top when the text level changes
 * (levelScroll.ts). Put the returned ref on the FlatList.
 */
export function useScrollTopOnLevelChange<L extends OffsetScrollable>(): RefObject<L | null> {
  const { level } = useTheme();
  const list = useRef<L | null>(null);
  const seen = useRef<TextLevel | null>(null);

  useEffect(() => {
    if (shouldScrollToTop(seen.current, level)) list.current?.scrollToOffset(TOP_OF_LIST);
    seen.current = level;
  }, [level]);

  return list;
}
