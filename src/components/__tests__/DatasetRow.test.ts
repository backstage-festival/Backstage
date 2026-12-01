import { themes } from "@/theme/theme";
import type { DatasetRowState } from "@/types/components";

import { datasetRowColors } from "../DatasetRow";

const STATES: readonly DatasetRowState[] = ["missing", "stale", "waiting", "downloading", "done", "failed"];

describe("datasetRowColors", () => {
  const c = themes.default.colors;

  it("shows the bar only while downloading (ink) and after a failure (error)", () => {
    expect(STATES.map((state) => datasetRowColors(themes.default, state).bar)).toEqual([
      null,
      null,
      null,
      c.textPrimary,
      null,
      c.error,
    ]);
  });

  it("colours the right column: success tick, ink percent, secondary words", () => {
    expect(datasetRowColors(themes.default, "done").trailing).toBe(c.success);
    expect(datasetRowColors(themes.default, "downloading").trailing).toBe(c.textPrimary);
    expect(datasetRowColors(themes.default, "waiting").trailing).toBe(c.textSecondary);
    expect(datasetRowColors(themes.default, "missing").trailing).toBe(c.textSecondary);
  });

  it("uses the theme tokens: white divider and track contrast in high contrast", () => {
    const hc = datasetRowColors(themes.highContrast, "downloading");
    expect(hc.divider).toBe(themes.highContrast.colors.divider);
    expect(hc.bar).not.toBe(hc.track);
    expect(hc.meta).toBe(themes.highContrast.colors.textSecondary);
  });

  it("follows the colour-vision success colour for the tick", () => {
    expect(datasetRowColors(themes.colorVision, "done").trailing).toBe(themes.colorVision.colors.success);
  });
});
