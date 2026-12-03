import { themes } from "@/theme/theme";

import { datasetRowColors } from "../DatasetRow";

describe("datasetRowColors", () => {
  const c = themes.default.colors;

  it("colours the right column: success tick, ink „Pobiera”, secondary words", () => {
    expect(datasetRowColors(themes.default, "done").trailing).toBe(c.success);
    expect(datasetRowColors(themes.default, "downloading").trailing).toBe(c.textPrimary);
    expect(datasetRowColors(themes.default, "waiting").trailing).toBe(c.textSecondary);
    expect(datasetRowColors(themes.default, "missing").trailing).toBe(c.textSecondary);
  });

  it("uses the theme tokens in high contrast", () => {
    const hc = datasetRowColors(themes.highContrast, "downloading");
    expect(hc.divider).toBe(themes.highContrast.colors.divider);
    expect(hc.meta).toBe(themes.highContrast.colors.textSecondary);
  });

  it("follows the colour-vision success colour for the tick", () => {
    expect(datasetRowColors(themes.colorVision, "done").trailing).toBe(themes.colorVision.colors.success);
  });
});
