import { strings } from "@/strings";

import { countBadgeText } from "../countBadgeText";

describe("countBadgeText (C10 · CountBadge)", () => {
  it.each([
    [0, null],
    [1, "1"],
    [9, "9"],
    [10, "9+"],
    [99, "9+"],
  ] as const)("count %p → %p", (value, expected) => {
    expect(countBadgeText(value, "count")).toBe(expected);
  });

  it("queued follows the same rules", () => {
    expect(countBadgeText(0, "queued")).toBeNull();
    expect(countBadgeText(2, "queued")).toBe("2");
    expect(countBadgeText(12, "queued")).toBe("9+");
  });

  it.each([-1, 2.5, Number.NaN, Number.POSITIVE_INFINITY])("invalid value %p → null", (value) => {
    expect(countBadgeText(value, "count")).toBeNull();
    expect(countBadgeText(value, "queued")).toBeNull();
    expect(countBadgeText(value, "new")).toBeNull();
  });

  it("tone new shows „Nowe” whatever the count (uppercase comes from the style)", () => {
    expect(countBadgeText(0, "new")).toBe(strings.tabs.badgeNew);
    expect(countBadgeText(1, "new")).toBe("Nowe");
    expect(countBadgeText(50, "new")).toBe("Nowe");
  });

  it("own max", () => {
    expect(countBadgeText(99, "count", 99)).toBe("99");
    expect(countBadgeText(100, "count", 99)).toBe("99+");
    expect(countBadgeText(4, "count", 3)).toBe("3+");
  });

  it("invalid max falls back to 9", () => {
    expect(countBadgeText(10, "count", 0)).toBe("9+");
    expect(countBadgeText(10, "count", Number.NaN)).toBe("9+");
  });
});
