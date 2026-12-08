/**
 * C09 focus frame (keyboard / switch access), pure – no React.
 *
 * C09 „ramka 3 focus + offset 2 + halo 6 focusHalo”, read from the element edge
 * outwards: 2 dp gap, 3 dp ring in colors.focus, and a halo in colors.focusHalo
 * that fills everything from the edge to 6 dp – so the gap and a 1 dp rim
 * outside the ring are dark and the light ring stands off any surface
 * (accent, laminate) and any background.
 *
 * Placement:
 * - "outside" (C09): around buttons and passes; needs 6 dp of free room.
 * - "list": rows of a list or a settings column. Outside horizontally (the
 *   screen padding is 16 dp), inside vertically: rows touch each other, so an
 *   outside ring would run under the next row and over its separator. No halo:
 *   rows sit on the background, the halo colour.
 * - "inside": segments of a joined control (parent overflow: hidden) and bare
 *   icon buttons (their 48 dp box already spills to a clipped edge). Ring
 *   only, on the element edge.
 */
import type { BorderWidthTokens, ColorTokens } from "@/theme/theme";

export type FocusRingPlacement = "outside" | "list" | "inside";

export type FocusRingTokens = Pick<BorderWidthTokens, "focus" | "focusOffset" | "focusHalo">;

/** One absolutely positioned frame; negative insets reach outside the element. */
export interface FocusRingLayer {
  readonly key: "halo" | "ring";
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
  readonly borderWidth: number;
  readonly borderRadius: number;
}

/** Corner radius of a frame `spread` dp outside an element with `radius` (square stays square). */
const grow = (radius: number, spread: number): number => (radius > 0 ? radius + spread : 0);

export function focusRingLayers(
  tokens: FocusRingTokens,
  elementRadius: number,
  placement: FocusRingPlacement,
): readonly FocusRingLayer[] {
  const ringOut = tokens.focusOffset + tokens.focus;
  switch (placement) {
    case "outside": {
      const halo = Math.max(tokens.focusHalo, ringOut);
      return [
        { key: "halo", top: -halo, right: -halo, bottom: -halo, left: -halo, borderWidth: halo, borderRadius: grow(elementRadius, halo) },
        {
          key: "ring",
          top: -ringOut,
          right: -ringOut,
          bottom: -ringOut,
          left: -ringOut,
          borderWidth: tokens.focus,
          borderRadius: grow(elementRadius, ringOut),
        },
      ];
    }
    case "list":
      return [
        { key: "ring", top: 0, right: -ringOut, bottom: 0, left: -ringOut, borderWidth: tokens.focus, borderRadius: elementRadius },
      ];
    case "inside":
      return [{ key: "ring", top: 0, right: 0, bottom: 0, left: 0, borderWidth: tokens.focus, borderRadius: elementRadius }];
  }
}

/**
 * What the ring is drawn on. "inside" rings lie on the element's own fill: a
 * selected segment or a bare icon button on a pass is laminate, where the light
 * colors.focus (= laminate in default / HC) disappears.
 */
export type FocusRingSurface = "dark" | "laminate";

/** Ring stroke: ink on laminate (textOnLaminate / laminate, H01), colors.focus elsewhere. */
export const focusRingStroke = (
  surface: FocusRingSurface,
  colors: Pick<ColorTokens, "focus" | "textOnLaminate">,
): string => (surface === "laminate" ? colors.textOnLaminate : colors.focus);

export const focusRingColor = (
  layer: FocusRingLayer,
  colors: Pick<ColorTokens, "focus" | "focusHalo" | "textOnLaminate">,
  surface: FocusRingSurface = "dark",
): string => (layer.key === "ring" ? focusRingStroke(surface, colors) : colors.focusHalo);

/* ------------------------------------------------------------------ */
/* Text fields (S01 / E01, S06 Composer)                                */
/* ------------------------------------------------------------------ */

/** S01: the error frame is 2.5 dp. */
export const FIELD_ERROR_BORDER = 2.5;

export interface FieldFrameInput {
  readonly focused: boolean;
  readonly error: boolean;
}

export interface FieldFrame {
  readonly borderColor: string;
  readonly borderWidth: number;
  /** How much thicker than the resting frame – take it off the padding, so the text does not move. */
  readonly extra: number;
}

/**
 * E01: the focused field gets a light frame (colors.focus, borderWidth.focus).
 * S01: an error frame stays while the focus is back in the field (error wins).
 */
export function fieldFrame(
  { focused, error }: FieldFrameInput,
  colors: Pick<ColorTokens, "focus" | "error" | "border">,
  widths: Pick<BorderWidthTokens, "control" | "focus">,
): FieldFrame {
  if (error) return { borderColor: colors.error, borderWidth: FIELD_ERROR_BORDER, extra: FIELD_ERROR_BORDER - widths.control };
  if (focused) return { borderColor: colors.focus, borderWidth: widths.focus, extra: widths.focus - widths.control };
  return { borderColor: colors.border, borderWidth: widths.control, extra: 0 };
}
