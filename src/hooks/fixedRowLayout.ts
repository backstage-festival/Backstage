/**
 * Pure getItemLayout logic shared by the lists (L-Listy). No React.
 *
 * Fixed heights hold at 100 % text only; at 150 / 200 % rows wrap, so the
 * list measures them itself (getItemLayout undefined).
 *
 * Offsets are counted the way VirtualizedList measures cells: from the top of
 * the content container, so `leading` (contentContainerStyle paddingTop) and
 * the ListHeaderComponent height come first.
 */
import type { TextLevel } from "@/theme/theme";

import type { RowLayout } from "./planRows";

export interface ItemLayout {
  readonly index: number;
  readonly length: number;
  readonly offset: number;
}

/** ListHeaderComponent height and the text level it was measured at. */
export interface HeaderMeasure {
  readonly height: number;
  readonly level: TextLevel;
}

/** Row length and offset from the first row (header and padding not included). */
export type RowLayoutAt = (index: number) => RowLayout;

export type GetItemLayout<T> = (data: ArrayLike<T> | null | undefined, index: number) => ItemLayout;

const NO_ROW: RowLayout = { length: 0, offset: 0 };

/** Rows of different heights, offsets precomputed (rowLayouts in planRows). */
export const fromLayouts =
  (layouts: readonly RowLayout[]): RowLayoutAt =>
  (index) =>
    layouts[index] ?? NO_ROW;

/** Rows of one height; `separator` = ItemSeparatorComponent height between them. */
export const uniformRows =
  (length: number, separator = 0): RowLayoutAt =>
  (index) => ({ length, offset: (length + separator) * index });

/**
 * The header measure after an onLayout. Keeps the previous object when nothing
 * changed, so the state setter does not re-render the list.
 */
export function nextHeaderMeasure(previous: HeaderMeasure | null, height: number, level: TextLevel): HeaderMeasure {
  return previous !== null && previous.height === height && previous.level === level ? previous : { height, level };
}

export interface FixedItemLayoutInput {
  readonly level: TextLevel;
  /** null until the header reported its first onLayout. */
  readonly header: HeaderMeasure | null;
  /** contentContainerStyle paddingTop – part of every measured cell offset. */
  readonly leading: number;
  readonly rowAt: RowLayoutAt;
}

/**
 * getItemLayout at 100 % text, otherwise undefined. Also undefined while the
 * header height is unknown or was measured at another text level: until the
 * header's new onLayout the old height would shift every offset.
 */
export function fixedItemLayout<T>({ level, header, leading, rowAt }: FixedItemLayoutInput): GetItemLayout<T> | undefined {
  if (level !== 0 || header === null || header.level !== level) return undefined;
  const start = leading + header.height;
  return (_data, index) => {
    const row = rowAt(index);
    return { index, length: row.length, offset: start + row.offset };
  };
}
