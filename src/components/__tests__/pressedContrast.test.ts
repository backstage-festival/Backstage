import { CONTRAST_THRESHOLD, contrastRatio } from "@/theme/contrast";
import { themes } from "@/theme/theme";

import { playedCodeBorder } from "../PerformanceCard";
import { radioMarkColor } from "../RadioGroup";

const ALL = [themes.default, themes.highContrast, themes.colorVision];

describe("frames on a pressed row (surfaceRaised) keep 3:1", () => {
  it.each(ALL.map((theme) => [theme.name, theme] as const))("%s", (_name, theme) => {
    const c = theme.colors;
    expect(contrastRatio(radioMarkColor(c, false, true), c.surfaceRaised)).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD.graphic);
    expect(contrastRatio(playedCodeBorder(c, true), c.surfaceRaised)).toBeGreaterThanOrEqual(CONTRAST_THRESHOLD.graphic);
  });

  it("keeps the resting look (border) when not pressed", () => {
    const c = themes.default.colors;
    expect(radioMarkColor(c, false, false)).toBe(c.border);
    expect(radioMarkColor(c, true, true)).toBe(c.textPrimary);
    expect(playedCodeBorder(c, false)).toBe(c.border);
  });
});
