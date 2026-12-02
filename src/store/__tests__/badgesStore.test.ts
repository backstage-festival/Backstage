import type { Badge, BadgeCode } from "@/domain/entities/Badge";
import type { CheckIn } from "@/domain/entities/Schedule";
import type { User } from "@/domain/entities/User";
import type { GetBadgesInput } from "@/use-cases/GetBadgesUseCase";

import { createAuthStore } from "../authStore";
import {
  type BadgesStoreDeps,
  createBadgesStore,
  selectEarnedCount,
  selectIsBadgeNew,
} from "../badgesStore";
import { resetOnLogout } from "../resetOnLogout";
import { deferred } from "../testing/deferred";

const STARTED_AT_ISO = "2027-07-03T20:00:00.000Z";
const STARTED_AT = Date.parse(STARTED_AT_ISO);

const badge = (code: BadgeCode, earnedAt: string | null): Badge => ({
  code,
  progress: earnedAt === null ? 0 : 1,
  goal: 1,
  earned: earnedAt !== null,
  earnedAt,
});

const checkIn = (id: string, createdAt: string): CheckIn => ({
  id,
  userId: "u-1",
  concertId: `c-${id}`,
  createdAt,
});

describe("badgesStore", () => {
  const makeDeps = () => ({
    getBadges: { execute: jest.fn<Promise<readonly Badge[]>, [GetBadgesInput]>() },
    loadCheckIns: jest.fn<Promise<readonly CheckIn[]>, [string]>(),
    now: jest.fn<number, []>(() => STARTED_AT),
  });
  let deps: ReturnType<typeof makeDeps>;

  beforeEach(() => {
    deps = makeDeps();
  });

  it("loads badges and check-ins sorted newest first", async () => {
    const badges = [badge("prepared", "2027-07-01T10:00:00.000Z"), badge("night_owl", null)];
    deps.getBadges.execute.mockResolvedValueOnce(badges);
    deps.loadCheckIns.mockResolvedValueOnce([
      checkIn("old", "2027-07-02T18:00:00Z"),
      checkIn("bad", "not a date"),
      checkIn("new", "2027-07-03T19:58:00Z"),
    ]);
    const store = createBadgesStore(deps satisfies BadgesStoreDeps);

    const loading = store.getState().load("u-1");
    expect(store.getState().loadStatus).toBe("loading");
    await expect(loading).resolves.toBe(true);

    expect(deps.getBadges.execute).toHaveBeenCalledWith({ userId: "u-1" });
    expect(deps.loadCheckIns).toHaveBeenCalledWith("u-1");
    expect(store.getState()).toMatchObject({ userId: "u-1", badges, loadStatus: "ready", lastError: null });
    expect(store.getState().checkIns.map((c) => c.id)).toEqual(["new", "old", "bad"]);
    expect(selectEarnedCount(store.getState())).toBe(1);
  });

  it("sets both lists in one update", async () => {
    deps.getBadges.execute.mockResolvedValueOnce([badge("prepared", null)]);
    deps.loadCheckIns.mockResolvedValueOnce([checkIn("a", "2027-07-02T18:00:00Z")]);
    const store = createBadgesStore(deps);
    const listener = jest.fn();
    store.subscribe(listener);

    await store.getState().load("u-1");

    // 1× clear userId, 1× loading, 1× data – never badges without check-ins.
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("sets an error and keeps data of the same user", async () => {
    deps.getBadges.execute
      .mockResolvedValueOnce([badge("prepared", "2027-07-01T10:00:00.000Z")])
      .mockRejectedValueOnce(new Error("db"));
    deps.loadCheckIns.mockResolvedValue([checkIn("a", "2027-07-02T18:00:00Z")]);
    const store = createBadgesStore(deps);
    await store.getState().load("u-1");

    await expect(store.getState().load("u-1")).resolves.toBe(false);

    expect(store.getState()).toMatchObject({ loadStatus: "error", lastError: { kind: "loadFailed" } });
    expect(store.getState().badges).toHaveLength(1);
    expect(store.getState().checkIns).toHaveLength(1);
  });

  it("keeps data of the same user visible while loading", async () => {
    deps.getBadges.execute.mockResolvedValueOnce([badge("prepared", null)]);
    deps.loadCheckIns.mockResolvedValue([]);
    const store = createBadgesStore(deps);
    await store.getState().load("u-1");
    deps.getBadges.execute.mockReturnValueOnce(deferred<readonly Badge[]>().promise);

    void store.getState().load("u-1");

    expect(store.getState()).toMatchObject({ loadStatus: "loading", userId: "u-1" });
    expect(store.getState().badges).toHaveLength(1);
  });

  it("clears data of another user right away", async () => {
    deps.getBadges.execute.mockResolvedValueOnce([badge("prepared", STARTED_AT_ISO)]);
    deps.loadCheckIns.mockResolvedValueOnce([checkIn("a", "2027-07-02T18:00:00Z")]);
    const store = createBadgesStore(deps);
    await store.getState().load("u-1");
    expect(store.getState().newCodes.size).toBe(1);
    const next = deferred<readonly Badge[]>();
    deps.getBadges.execute.mockReturnValueOnce(next.promise);
    deps.loadCheckIns.mockResolvedValueOnce([]);

    const loading = store.getState().load("u-2");

    expect(store.getState()).toMatchObject({ userId: "u-2", badges: [], checkIns: [], loadStatus: "loading" });
    expect(store.getState().newCodes.size).toBe(0);
    next.resolve([]);
    await loading;
  });

  it("ignores an older response that settles after a newer one", async () => {
    const first = deferred<readonly Badge[]>();
    const second = deferred<readonly Badge[]>();
    deps.getBadges.execute.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    deps.loadCheckIns.mockResolvedValue([]);
    const store = createBadgesStore(deps);

    const older = store.getState().load("u-1");
    const newer = store.getState().load("u-1");
    second.resolve([badge("night_owl", null)]);
    await expect(newer).resolves.toBe(true);
    first.resolve([badge("prepared", null)]);
    await expect(older).resolves.toBe(false);

    expect(store.getState().badges.map((b) => b.code)).toEqual(["night_owl"]);
  });

  it("ignores an older failure that settles after a newer success", async () => {
    const first = deferred<readonly CheckIn[]>();
    deps.getBadges.execute.mockResolvedValue([]);
    deps.loadCheckIns.mockReturnValueOnce(first.promise).mockResolvedValueOnce([]);
    const store = createBadgesStore(deps);

    const older = store.getState().load("u-1");
    await store.getState().load("u-1");
    first.reject(new Error("late"));
    await expect(older).resolves.toBe(false);

    expect(store.getState()).toMatchObject({ loadStatus: "ready", lastError: null });
  });

  it("reset() returns to the initial state and drops a late response", async () => {
    const pending = deferred<readonly Badge[]>();
    deps.getBadges.execute.mockReturnValueOnce(pending.promise);
    deps.loadCheckIns.mockResolvedValue([checkIn("a", "2027-07-02T18:00:00Z")]);
    const store = createBadgesStore(deps);

    const loading = store.getState().load("u-1");
    store.getState().reset();
    pending.resolve([badge("prepared", STARTED_AT_ISO)]);
    await expect(loading).resolves.toBe(false);

    expect(store.getState()).toMatchObject({
      userId: null,
      badges: [],
      checkIns: [],
      loadStatus: "idle",
      lastError: null,
    });
    expect(store.getState().newCodes.size).toBe(0);
  });

  describe("new badges", () => {
    it("marks only badges earned since load() started", async () => {
      deps.getBadges.execute.mockResolvedValueOnce([
        badge("prepared", STARTED_AT_ISO), // saved during this load (same ms)
        badge("night_owl", "2027-07-03T20:00:05.000Z"), // saved during this load
        badge("all_three_days", "2027-07-03T19:59:59.999Z"), // saved earlier
        badge("three_stages", null), // not earned
      ]);
      deps.loadCheckIns.mockResolvedValueOnce([]);
      const store = createBadgesStore(deps);

      await store.getState().load("u-1");

      const state = store.getState();
      expect([...state.newCodes].sort()).toEqual(["night_owl", "prepared"]);
      expect(selectIsBadgeNew("prepared")(state)).toBe(true);
      expect(selectIsBadgeNew("all_three_days")(state)).toBe(false);
      expect(selectIsBadgeNew("three_stages")(state)).toBe(false);
    });

    it("takes the start time before calling the use case", async () => {
      const order: string[] = [];
      deps.now.mockImplementation(() => {
        order.push("now");
        return STARTED_AT;
      });
      deps.getBadges.execute.mockImplementation(async () => {
        order.push("getBadges");
        return [];
      });
      deps.loadCheckIns.mockResolvedValueOnce([]);
      const store = createBadgesStore(deps);

      await store.getState().load("u-1");

      expect(order).toEqual(["now", "getBadges"]);
    });

    it("does not mark an earned flag with a late date but earned=false", async () => {
      deps.getBadges.execute.mockResolvedValueOnce([
        { code: "three_stages", progress: 2, goal: 3, earned: false, earnedAt: "2027-07-03T21:00:00.000Z" },
      ]);
      deps.loadCheckIns.mockResolvedValueOnce([]);
      const store = createBadgesStore(deps);

      await store.getState().load("u-1");

      expect(store.getState().newCodes.size).toBe(0);
    });

    it("treats an invalid earnedAt as not new without throwing", async () => {
      deps.getBadges.execute.mockResolvedValueOnce([badge("prepared", "garbage")]);
      deps.loadCheckIns.mockResolvedValueOnce([]);
      const store = createBadgesStore(deps);

      await expect(store.getState().load("u-1")).resolves.toBe(true);

      expect(store.getState().newCodes.size).toBe(0);
    });

    it("is no longer new on the next load with the same data", async () => {
      const badges = [badge("prepared", STARTED_AT_ISO)];
      deps.getBadges.execute.mockResolvedValue(badges);
      deps.loadCheckIns.mockResolvedValue([]);
      const store = createBadgesStore(deps);
      await store.getState().load("u-1");
      expect(selectIsBadgeNew("prepared")(store.getState())).toBe(true);
      deps.now.mockReturnValue(STARTED_AT + 60_000);

      await store.getState().load("u-1");

      expect(store.getState().newCodes.size).toBe(0);
    });
  });

  it("is reset on logout", async () => {
    const login = jest.fn<Promise<User>, [string, string]>().mockResolvedValue({
      id: "u-1",
      login: "u-1",
      passwordHash: "hash",
      createdAt: "2027-07-01T10:00:00.000Z",
    });
    const authStore = createAuthStore({ login, register: jest.fn() });
    deps.getBadges.execute.mockResolvedValue([badge("prepared", STARTED_AT_ISO)]);
    deps.loadCheckIns.mockResolvedValue([checkIn("a", "2027-07-02T18:00:00Z")]);
    const store = createBadgesStore(deps);
    const unsubscribe = resetOnLogout(authStore, [store]);
    await authStore.getState().login("u-1", "secret");
    await store.getState().load("u-1");

    authStore.getState().logout();

    expect(store.getState()).toMatchObject({ userId: null, badges: [], checkIns: [], loadStatus: "idle" });
    expect(store.getState().newCodes.size).toBe(0);
    unsubscribe();
  });
});
