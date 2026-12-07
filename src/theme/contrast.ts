/**
 * H01 contrast rules as data + WCAG 2.2 maths, pure – no React.
 * Replaces scripts/check-contrast.ts from H01 / K: the Jest test
 * (src/theme/__tests__/contrast.test.ts) recomputes every allowed pair from
 * the hex values in theme.ts, in every theme.
 */
import type { ColorTokens } from "./theme";

/** H01: text AAA 7:1, large text 4.5:1 (AAA), frames and graphics 3:1. */
export type ContrastKind = "text" | "largeText" | "graphic";

export const CONTRAST_THRESHOLD: Readonly<Record<ContrastKind, number>> = {
  text: 7,
  largeText: 4.5,
  graphic: 3,
};

export type ColorToken = keyof ColorTokens;
export type ThemeName = "default" | "highContrast" | "colorVision";

export interface ContrastPair {
  /** Text, icon or frame colour. */
  readonly fg: ColorToken;
  /** What it is drawn on. */
  readonly bg: ColorToken;
  readonly kind: ContrastKind;
  /** Only in these themes (H01 lists the pair there only); default = all three. */
  readonly themes?: readonly ThemeName[];
}

/**
 * Every pair H01 allows („pary spoza listy są zabronione”), the three theme
 * columns merged. A pair listed in one column holds in all of them unless
 * `themes` narrows it.
 */
export const ALLOWED_PAIRS: readonly ContrastPair[] = [
  // Text on the dark surfaces
  { fg: "textPrimary", bg: "background", kind: "text" },
  { fg: "textPrimary", bg: "surface", kind: "text" },
  { fg: "textPrimary", bg: "surfaceRaised", kind: "text" },
  { fg: "textSecondary", bg: "background", kind: "text" },
  { fg: "textSecondary", bg: "surface", kind: "text" },
  { fg: "textSecondary", bg: "surfaceRaised", kind: "text" },
  { fg: "textOffline", bg: "background", kind: "text" },
  { fg: "textOffline", bg: "surface", kind: "text" },
  // HC only: disabled controls are readable there (#9E9E9E, 7,8:1); default has no pair – see the exceptions.
  { fg: "textDisabled", bg: "background", kind: "text", themes: ["highContrast"] },
  // Laminate (passes, own bubbles, active tabs)
  { fg: "textOnLaminate", bg: "laminate", kind: "text" },
  { fg: "textOnLaminateSecondary", bg: "laminate", kind: "text" },
  // Zone and status fills
  { fg: "textOnAccent", bg: "accent", kind: "text" },
  { fg: "textOnAccent", bg: "accentPressed", kind: "largeText" },
  { fg: "textOnAccent", bg: "success", kind: "text" },
  { fg: "textOnAccent", bg: "warning", kind: "text" },
  // Coloured text / icons on the dark surfaces
  { fg: "accent", bg: "background", kind: "text" },
  { fg: "success", bg: "background", kind: "text" },
  { fg: "success", bg: "surface", kind: "text" },
  { fg: "warning", bg: "background", kind: "text" },
  { fg: "warning", bg: "surface", kind: "text" },
  { fg: "error", bg: "background", kind: "text" },
  { fg: "error", bg: "surface", kind: "text" },
  // Frames and graphics
  { fg: "border", bg: "background", kind: "graphic" },
  { fg: "border", bg: "surface", kind: "graphic" },
  { fg: "focus", bg: "background", kind: "graphic" },
  { fg: "offline", bg: "background", kind: "graphic" },
  // Map (WebView)
  { fg: "mapWaterHatch", bg: "mapWater", kind: "graphic" },
  { fg: "mapLabel", bg: "mapBuilding", kind: "text" },
];

/**
 * Exceptions H01 names by purpose, not by contrast: disabled controls
 * (textDisabled, WCAG 1.4.3 exempts inactive UI) and list separators
 * (divider, decoration). They are never used for meaning.
 */
export const DECORATIVE_TOKENS: readonly ColorToken[] = ["textDisabled", "divider"];

/* ------------------------------------------------------------------ */
/* WCAG 2.2                                                             */
/* ------------------------------------------------------------------ */

const HEX = /^#([0-9a-f]{6})$/i;

/** „#FF7A3A” → [255, 122, 58]. Only #RRGGBB (theme.ts has no alpha colours). */
export function hexToRgb(hex: string): readonly [number, number, number] {
  const match = HEX.exec(hex);
  if (match === null || match[1] === undefined) throw new Error(`Not a #RRGGBB colour: ${hex}`);
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** sRGB channel 0–255 → linear (WCAG 2.2 relative luminance). */
function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** (L1 + 0,05) / (L2 + 0,05), lighter over darker: 1–21. Order of the arguments does not matter. */
export function contrastRatio(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  const [lighter, darker] = a >= b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

export const meetsContrast = (kind: ContrastKind, ratio: number): boolean => ratio >= CONTRAST_THRESHOLD[kind];

/**
 * WCAG „large text”: at least 18 pt (24 px), or 14 pt (18,66 px) bold.
 * Sizes in dp (1 dp = 1 CSS px on Android at density 1).
 */
export const LARGE_TEXT_MIN = 24;
export const LARGE_BOLD_TEXT_MIN = 18.66;

export function isLargeText(fontSize: number, bold: boolean): boolean {
  return fontSize >= LARGE_TEXT_MIN || (bold && fontSize >= LARGE_BOLD_TEXT_MIN);
}
