import { badgesScreenState } from "../useBadgesScreen";

const input = (p: Partial<Parameters<typeof badgesScreenState>[0]> = {}) => ({
  loadStatus: "ready" as const,
  badgeCount: 4,
  earnedCount: 1,
  checkInRowCount: 2,
  ...p,
});

describe("badgesScreenState", () => {
  it("shows the skeleton only while there is nothing to show yet", () => {
    expect(badgesScreenState(input({ loadStatus: "idle", badgeCount: 0, earnedCount: 0, checkInRowCount: 0 }))).toBe(
      "loading",
    );
    expect(badgesScreenState(input({ loadStatus: "loading", badgeCount: 0, earnedCount: 0, checkInRowCount: 0 }))).toBe(
      "loading",
    );
  });

  it("keeps the data on screen while reloading on focus", () => {
    expect(badgesScreenState(input({ loadStatus: "loading" }))).toBe("ready");
  });

  it("shows the error only without data", () => {
    expect(badgesScreenState(input({ loadStatus: "error", badgeCount: 0, earnedCount: 0, checkInRowCount: 0 }))).toBe(
      "error",
    );
    expect(badgesScreenState(input({ loadStatus: "error" }))).toBe("ready");
  });

  it("is empty with nothing earned and no check-in, also while reloading or after an error", () => {
    const nothing = { earnedCount: 0, checkInRowCount: 0 };
    expect(badgesScreenState(input(nothing))).toBe("empty");
    expect(badgesScreenState(input({ ...nothing, loadStatus: "loading" }))).toBe("empty");
    expect(badgesScreenState(input({ ...nothing, loadStatus: "error" }))).toBe("empty");
    expect(badgesScreenState(input({ ...nothing, badgeCount: 0 }))).toBe("empty");
  });

  it("is ready with a check-in even before the first badge", () => {
    expect(badgesScreenState(input({ earnedCount: 0, checkInRowCount: 1 }))).toBe("ready");
    expect(badgesScreenState(input({ earnedCount: 1, checkInRowCount: 0 }))).toBe("ready");
  });
});
