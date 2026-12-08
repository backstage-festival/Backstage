import { inertPressableProps } from "../inert";

describe("inertPressableProps", () => {
  it("a live control keeps the Pressable defaults", () => {
    expect(inertPressableProps(false)).toBeNull();
  });

  it("a preview control is neither accessible nor focusable (both needed on Android)", () => {
    expect(inertPressableProps(true)).toEqual({ accessible: false, focusable: false });
  });
});
