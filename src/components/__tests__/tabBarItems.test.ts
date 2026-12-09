import { buildTabBarItems, TAB_ROUTES, tabAccessibilityLabel, tabIdForRoute } from "../tabBarItems";

describe("tabIdForRoute (C10)", () => {
  it.each([
    ["index", "plan"],
    ["map", "map"],
    ["crew", "crew"],
    ["tent", "tent"],
    ["return", "return"],
  ] as const)("%s → %s", (route, id) => {
    expect(tabIdForRoute(route)).toBe(id);
  });

  it.each(["plan", "settings", "", "tent/[placeId]"])("unknown route %p → null", (route) => {
    expect(tabIdForRoute(route)).toBeNull();
  });
});

describe("buildTabBarItems (C10)", () => {
  it("keeps the C10 order, titles and icons", () => {
    const items = buildTabBarItems(0);
    expect(items.map((item) => item.id)).toEqual(["plan", "map", "crew", "tent", "return"]);
    expect(items.map((item) => item.label)).toEqual(["Plan", "Mapa", "Ekipa", "Namiot", "Powrót"]);
    expect(items.map((item) => item.icon)).toEqual(["plan", "map", "crew", "tent", "return"]);
    expect(TAB_ROUTES.map((route) => route.name)).toEqual(["index", "map", "crew", "tent", "return"]);
  });

  it.each([0, -1])("no badge for %i queued", (queued) => {
    expect(buildTabBarItems(queued).every((item) => item.badge === undefined)).toBe(true);
  });

  it("only crew gets the queued badge", () => {
    const items = buildTabBarItems(2);
    expect(items.find((item) => item.id === "crew")?.badge).toEqual({ value: 2, tone: "queued" });
    expect(items.filter((item) => item.badge !== undefined)).toHaveLength(1);
  });
});

describe("tabAccessibilityLabel (C10)", () => {
  it("without a queue: „Ekipa, 3 z 5”", () => {
    const items = buildTabBarItems(0);
    expect(tabAccessibilityLabel(items[2]!, 2, items.length)).toBe("Ekipa, 3 z 5");
    expect(tabAccessibilityLabel(items[0]!, 0, items.length)).toBe("Plan, 1 z 5");
  });

  it("with a queue: „Ekipa, 2 wiadomości w kolejce, 3 z 5”", () => {
    const items = buildTabBarItems(2);
    expect(tabAccessibilityLabel(items[2]!, 2, items.length)).toBe("Ekipa, 2 wiadomości w kolejce, 3 z 5");
    expect(tabAccessibilityLabel(items[3]!, 3, items.length)).toBe("Namiot, 4 z 5");
  });

  it("a count badge does not change the label (unread counter is a TODO)", () => {
    const item = { id: "crew", label: "Ekipa", icon: "crew", badge: { value: 3, tone: "count" } } as const;
    expect(tabAccessibilityLabel(item, 2, 5)).toBe("Ekipa, 3 z 5");
  });
});
