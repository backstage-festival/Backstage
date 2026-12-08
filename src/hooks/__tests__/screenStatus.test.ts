import type { LoadStatus } from "@/store/optimistic";

import {
  crewStatusOf,
  dataStatusOf,
  guideStatusOf,
  lookupStatusOf,
  packageOnPhoneOf,
  planStatusOf,
  returnStatusOf,
  tentStatusOf,
} from "../screenStatus";

const PENDING: readonly LoadStatus[] = ["idle", "loading"];

describe("dataStatusOf", () => {
  it.each(PENDING)("is loading while %s without data", (loadStatus) => {
    expect(dataStatusOf(loadStatus, false)).toBe("loading");
  });

  it("is an error after a failed read without data, empty after a good one", () => {
    expect(dataStatusOf("error", false)).toBe("error");
    expect(dataStatusOf("ready", false)).toBe("empty");
  });

  it.each<LoadStatus>(["idle", "loading", "error", "ready"])("shows data already in RAM (%s)", (loadStatus) => {
    expect(dataStatusOf(loadStatus, true)).toBe("ready");
  });
});

describe("planStatusOf (S04)", () => {
  it("tells a read error from a missing line-up", () => {
    expect(planStatusOf("error", 0)).toBe("loadError");
    expect(planStatusOf("ready", 0)).toBe("noLineup");
  });

  it("is loading before the first read ends", () => {
    expect(planStatusOf("idle", 0)).toBe("loading");
    expect(planStatusOf("loading", 0)).toBe("loading");
  });

  it("keeps the line-up on screen after a failed reload", () => {
    expect(planStatusOf("error", 12)).toBe("ready");
    expect(planStatusOf("loading", 12)).toBe("ready");
  });
});

describe("lookupStatusOf (S05 card)", () => {
  const lookup = (p: Partial<Parameters<typeof lookupStatusOf>[0]> = {}) =>
    lookupStatusOf({ id: "c1", found: false, loadStatus: "ready", ...p });

  it("is notFound without an id, whatever the store does", () => {
    expect(lookup({ id: null, loadStatus: "loading" })).toBe("notFound");
    expect(lookup({ id: null, loadStatus: "error" })).toBe("notFound");
  });

  it("is loading until the read ends", () => {
    expect(lookup({ loadStatus: "idle" })).toBe("loading");
    expect(lookup({ loadStatus: "loading" })).toBe("loading");
  });

  it("is a read error, not notFound, when the read failed", () => {
    expect(lookup({ loadStatus: "error" })).toBe("loadError");
  });

  it("is notFound for an unknown id after a good read", () => {
    expect(lookup({ loadStatus: "ready" })).toBe("notFound");
  });

  it("shows the item already in RAM even after a failed reload", () => {
    expect(lookup({ found: true, loadStatus: "error" })).toBe("ready");
    expect(lookup({ found: true, loadStatus: "loading" })).toBe("ready");
  });
});

describe("guideStatusOf (07b)", () => {
  const guide = (p: Partial<Parameters<typeof guideStatusOf>[0]> = {}) =>
    guideStatusOf({ id: "p1", found: true, loadStatus: "ready", permissionDenied: false, ...p });

  it("guides to a found place", () => {
    expect(guide()).toBe("ready");
  });

  it("asks for the permission only once the place is known", () => {
    expect(guide({ permissionDenied: true })).toBe("noPermission");
    expect(guide({ found: false, loadStatus: "loading", permissionDenied: true })).toBe("loading");
    expect(guide({ found: false, permissionDenied: true })).toBe("notFound");
  });

  it("is a read error, not notFound, when placesStore failed to read", () => {
    expect(guide({ found: false, loadStatus: "error" })).toBe("loadError");
  });

  it("keeps guiding when a reload fails with the place in RAM", () => {
    expect(guide({ loadStatus: "error" })).toBe("ready");
  });
});

describe("crewStatusOf (S06)", () => {
  it("follows dataStatusOf with the message count", () => {
    expect(crewStatusOf("loading", 0)).toBe("loading");
    expect(crewStatusOf("error", 0)).toBe("error");
    expect(crewStatusOf("ready", 0)).toBe("empty");
    expect(crewStatusOf("error", 3)).toBe("ready");
  });
});

describe("tentStatusOf (S07)", () => {
  const tent = (p: Partial<Parameters<typeof tentStatusOf>[0]> = {}) =>
    tentStatusOf({ loadStatus: "ready", placeCount: 0, noLocation: false, ...p });

  it("shows the places whatever went wrong", () => {
    expect(tent({ placeCount: 2, loadStatus: "error", noLocation: true })).toBe("ready");
  });

  it("is loading, then no GPS, read error or empty", () => {
    expect(tent({ loadStatus: "loading" })).toBe("loading");
    expect(tent({ noLocation: true })).toBe("noLocation");
    expect(tent({ loadStatus: "error" })).toBe("loadError");
    expect(tent()).toBe("empty");
  });
});

describe("returnStatusOf (S08)", () => {
  const ret = (p: Partial<Parameters<typeof returnStatusOf>[0]> = {}) =>
    returnStatusOf({ loadStatus: "ready", stopCount: 2, timetableCount: 2, rowCount: 5, packageOnPhone: true, ...p });

  it("without stops: loading, error or no data", () => {
    expect(ret({ stopCount: 0, loadStatus: "loading" })).toBe("loading");
    expect(ret({ stopCount: 0, loadStatus: "error" })).toBe("error");
    expect(ret({ stopCount: 0, packageOnPhone: false })).toBe("noData");
  });

  it("no stops with the package on the phone: none within 500 m, not missing data (#85)", () => {
    expect(ret({ stopCount: 0, packageOnPhone: true })).toBe("noStopsNearby");
    expect(ret({ stopCount: 0, packageOnPhone: false })).toBe("noData");
    // The line-up is still being read: no guess, the skeleton stays.
    expect(ret({ stopCount: 0, packageOnPhone: null })).toBe("loading");
    // A transit read error wins over both.
    expect(ret({ stopCount: 0, packageOnPhone: true, loadStatus: "error" })).toBe("error");
  });

  it("packageOnPhoneOf: event.downloadedAt from lineupStore", () => {
    expect(packageOnPhoneOf("ready", "2027-06-30T14:02:00+02:00")).toBe(true);
    expect(packageOnPhoneOf("loading", "2027-06-30T14:02:00+02:00")).toBe(true);
    expect(packageOnPhoneOf("ready", null)).toBe(false);
    expect(packageOnPhoneOf("error", null)).toBe(false);
    expect(packageOnPhoneOf("idle", null)).toBeNull();
    expect(packageOnPhoneOf("loading", null)).toBeNull();
  });

  it("with stops but nothing ahead: no timetable vs nothing left today", () => {
    expect(ret({ rowCount: 0, timetableCount: 0 })).toBe("noData");
    expect(ret({ rowCount: 0 })).toBe("nothingLeft");
  });

  it("keeps the departures after a failed reload", () => {
    expect(ret({ loadStatus: "error" })).toBe("ready");
  });
});
