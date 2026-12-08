import {
  ALLOWED_PAIRS,
  CONTRAST_THRESHOLD,
  contrastRatio,
  hexToRgb,
  isLargeText,
  meetsContrast,
  relativeLuminance,
  type ThemeName,
} from "../contrast";
import { themes } from "../theme";

const THEME_NAMES: readonly ThemeName[] = ["default", "highContrast", "colorVision"];

describe("contrastRatio (WCAG 2.2)", () => {
  it("is 21:1 for black on white, in either order", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
  });

  it("is 1:1 for a colour on itself", () => {
    expect(contrastRatio("#FF7A3A", "#FF7A3A")).toBe(1);
  });

  it("matches known reference values", () => {
    // Mid grey #777777 on white: the classic 4,48:1 just under AA.
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
    // H01: textPrimary on background 16,9:1, textOnAccent on accentPressed 6,3:1.
    expect(contrastRatio("#F1EFE8", "#0D0D0C")).toBeCloseTo(16.9, 1);
    expect(contrastRatio("#0D0D0C", "#F0692B")).toBeCloseTo(6.26, 2);
  });

  it("reads #RRGGBB and refuses anything else", () => {
    expect(hexToRgb("#ff7a3a")).toEqual([255, 122, 58]);
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 5);
    expect(() => hexToRgb("#FFF")).toThrow();
    expect(() => hexToRgb("rgba(0,0,0,0.5)")).toThrow();
  });

  it("applies the H01 thresholds", () => {
    expect(CONTRAST_THRESHOLD).toEqual({ text: 7, largeText: 4.5, graphic: 3 });
    expect(meetsContrast("text", 6.99)).toBe(false);
    expect(meetsContrast("largeText", 6.26)).toBe(true);
    expect(meetsContrast("graphic", 3)).toBe(true);
  });
});

describe("isLargeText (WCAG: ≥ 24 px, or ≥ 18,66 px bold)", () => {
  it("draws the line at 24 and at 18,66 bold", () => {
    expect(isLargeText(24, false)).toBe(true);
    expect(isLargeText(23, false)).toBe(false);
    expect(isLargeText(19, true)).toBe(true);
    expect(isLargeText(18, true)).toBe(false);
  });
});

describe("CheckInRange „Ty” marker (graphic 3:1)", () => {
  it.each(THEME_NAMES)("%s: the outline stands off the success zone, the core off the track and the background", (name) => {
    const c = themes[name].colors;
    expect(contrastRatio(c.textOnAccent, c.success)).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD.graphic);
    expect(contrastRatio(c.textPrimary, c.surfaceRaised)).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD.graphic);
    expect(contrastRatio(c.textPrimary, c.background)).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD.graphic);
  });
});

describe("FocusRing ring on its surface (graphic 3:1)", () => {
  it.each(THEME_NAMES)("%s: focus on the background, textOnLaminate on a laminate segment", (name) => {
    const c = themes[name].colors;
    expect(contrastRatio(c.focus, c.background)).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD.graphic);
    expect(contrastRatio(c.textOnLaminate, c.laminate)).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD.graphic);
    // Why not focus on laminate: in default / HC they are the same colour.
    expect(contrastRatio(c.focus, c.laminate)).toBeLessThan(CONTRAST_THRESHOLD.graphic);
  });
});

describe("H01 allowed pairs", () => {
  const cases = THEME_NAMES.flatMap((name) =>
    ALLOWED_PAIRS.filter((pair) => pair.themes === undefined || pair.themes.includes(name)).map(
      (pair) => [name, pair.fg, pair.bg, pair.kind] as const,
    ),
  );

  it.each(cases)("%s: %s on %s meets %s", (name, fg, bg, kind) => {
    const colors = themes[name].colors;
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD[kind]);
  });

  it("has no duplicate pairs", () => {
    const keys = ALLOWED_PAIRS.map((pair) => `${pair.fg}/${pair.bg}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
