import { shouldScrollToTop, TOP_OF_LIST } from "../levelScroll";

describe("shouldScrollToTop", () => {
  it("does nothing on the first render", () => {
    expect(shouldScrollToTop(null, 0)).toBe(false);
    expect(shouldScrollToTop(null, 2)).toBe(false);
  });

  it("does nothing while the level stays the same (other re-renders)", () => {
    expect(shouldScrollToTop(0, 0)).toBe(false);
    expect(shouldScrollToTop(2, 2)).toBe(false);
  });

  it("goes back to the top after every level change, both ways", () => {
    expect(shouldScrollToTop(0, 2)).toBe(true);
    expect(shouldScrollToTop(2, 0)).toBe(true);
    expect(shouldScrollToTop(1, 2)).toBe(true);
  });

  it("scrolls to offset 0 without animation", () => {
    expect(TOP_OF_LIST).toEqual({ offset: 0, animated: false });
  });
});
