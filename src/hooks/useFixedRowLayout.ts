import { useCallback, useMemo, useState } from "react";
import type { LayoutChangeEvent } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";

import { fixedItemLayout, type GetItemLayout, type HeaderMeasure, nextHeaderMeasure, type RowLayoutAt } from "./fixedRowLayout";

export interface FixedRowLayout<T> {
  /** Put on the View wrapping the whole ListHeaderComponent. */
  readonly onHeaderLayout: (event: LayoutChangeEvent) => void;
  readonly getItemLayout: GetItemLayout<T> | undefined;
}

/**
 * L-Listy: header height from onLayout + getItemLayout only at 100 % text.
 * `rowAt` must be stable (module constant or useMemo), `leading` is the list's
 * contentContainerStyle paddingTop.
 */
export function useFixedRowLayout<T>(rowAt: RowLayoutAt, leading: number): FixedRowLayout<T> {
  const { level } = useTheme();
  const [header, setHeader] = useState<HeaderMeasure | null>(null);

  // Re-created per level: the onLayout after a text-size change is tagged with the new level.
  const onHeaderLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { height } = event.nativeEvent.layout;
      setHeader((previous) => nextHeaderMeasure(previous, height, level));
    },
    [level],
  );

  const getItemLayout = useMemo(() => fixedItemLayout<T>({ level, header, leading, rowAt }), [level, header, leading, rowAt]);

  return { onHeaderLayout, getItemLayout };
}
