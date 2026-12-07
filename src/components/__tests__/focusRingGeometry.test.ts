import { strings } from "@/strings";
import { radius, themes } from "@/theme/theme";

import { FIELD_ERROR_BORDER, fieldFrame, focusRingColor, focusRingLayers, focusRingStroke } from "../focusRingGeometry";

const tokens = themes.default.borderWidth;

describe("focusRingLayers (C09: ring 3 + offset 2 + halo 6)", () => {
  it("draws the halo 6 dp out and the ring 2–5 dp out of the element (outside)", () => {
    const [halo, ring] = focusRingLayers(tokens, radius.button, "outside");
    expect(halo).toEqual({ key: "halo", top: -6, right: -6, bottom: -6, left: -6, borderWidth: 6, borderRadius: radius.button + 6 });
    expect(ring).toEqual({ key: "ring", top: -5, right: -5, bottom: -5, left: -5, borderWidth: 3, borderRadius: radius.button + 5 });
  });

  it("keeps square corners square", () => {
    const layers = focusRingLayers(tokens, 0, "outside");
    expect(layers.map((layer) => layer.borderRadius)).toEqual([0, 0]);
  });

  it("stays inside vertically in a list (no halo, no overlap with the next row)", () => {
    expect(focusRingLayers(tokens, 0, "list")).toEqual([
      { key: "ring", top: 0, right: -5, bottom: 0, left: -5, borderWidth: 3, borderRadius: 0 },
    ]);
  });

  it("sits on the element edge when the parent clips (inside)", () => {
    expect(focusRingLayers(tokens, radius.button, "inside")).toEqual([
      { key: "ring", top: 0, right: 0, bottom: 0, left: 0, borderWidth: 3, borderRadius: radius.button },
    ]);
  });

  it("takes the ring and halo colours from the theme", () => {
    for (const theme of [themes.default, themes.highContrast]) {
      const [halo, ring] = focusRingLayers(theme.borderWidth, radius.button, "outside");
      expect(halo && focusRingColor(halo, theme.colors)).toBe(theme.colors.focusHalo);
      expect(ring && focusRingColor(ring, theme.colors)).toBe(theme.colors.focus);
    }
  });
});

describe("fieldFrame (E01 / S01)", () => {
  const theme = themes.default;
  const frame = (focused: boolean, error: boolean) =>
    fieldFrame({ focused, error }, theme.colors, theme.borderWidth);

  it("rests on the border colour and control width", () => {
    expect(frame(false, false)).toEqual({ borderColor: theme.colors.border, borderWidth: tokens.control, extra: 0 });
  });

  it("is light and focus-wide while focused, the padding gives the extra back", () => {
    expect(frame(true, false)).toEqual({
      borderColor: theme.colors.focus,
      borderWidth: tokens.focus,
      extra: tokens.focus - tokens.control,
    });
  });

  it("keeps the error frame when the focus comes back to the field", () => {
    expect(frame(true, true)).toEqual({
      borderColor: theme.colors.error,
      borderWidth: FIELD_ERROR_BORDER,
      extra: FIELD_ERROR_BORDER - tokens.control,
    });
  });
});

describe("TalkBack labels (C09, C10)", () => {
  it("names the object of a destructive action", () => {
    expect(strings.tent.a11y.deletePlace("Parking P2")).toBe("Usuń Parking P2");
    expect(strings.message.a11y.deleteLabel).toBe("Usuń wiadomość");
  });

  it("reads the tab position without the role word (TalkBack adds it for role tab)", () => {
    expect(strings.tabs.tab("Ekipa", 3, 5)).toBe("Ekipa, 3 z 5");
  });
});

describe("focusRingStroke (ring colour by the surface under it)", () => {
  it.each(["default", "highContrast", "colorVision"] as const)("%s: ink on laminate, colors.focus elsewhere", (name) => {
    const c = themes[name].colors;
    expect(focusRingStroke("laminate", c)).toBe(c.textOnLaminate);
    expect(focusRingStroke("dark", c)).toBe(c.focus);
  });

  it("colours only the ring – the halo stays focusHalo", () => {
    const c = themes.default.colors;
    const [ring] = focusRingLayers(tokens, 0, "inside");
    const [halo] = focusRingLayers(tokens, radius.button, "outside");
    expect(ring && focusRingColor(ring, c, "laminate")).toBe(c.textOnLaminate);
    expect(halo && focusRingColor(halo, c, "laminate")).toBe(c.focusHalo);
  });

  it("defaults to the dark surface", () => {
    const c = themes.default.colors;
    const [ring] = focusRingLayers(tokens, 0, "inside");
    expect(ring && focusRingColor(ring, c)).toBe(c.focus);
  });
});
