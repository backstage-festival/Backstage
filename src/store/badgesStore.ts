import { createStore } from "zustand/vanilla";

import type { Badge, BadgeCode } from "@/domain/entities/Badge";
import type { CheckIn } from "@/domain/entities/Schedule";
import type { GetBadgesUseCase } from "@/use-cases/GetBadgesUseCase";

import type { LoadStatus } from "./optimistic";

export interface BadgesStoreDeps {
  readonly getBadges: Pick<GetBadgesUseCase, "execute">;
  // TODO(#22/#32): provided by DI
  readonly loadCheckIns: (userId: string) => Promise<readonly CheckIn[]>;
  /** Clock in ms – injected so tests can pin "now". */
  readonly now: () => number;
}

export type BadgesError = { readonly kind: "loadFailed" };

export interface BadgesData {
  readonly userId: string | null;
  readonly badges: readonly Badge[];
  /** Newest createdAt first; check-ins with an invalid date go last. */
  readonly checkIns: readonly CheckIn[];
  /** Badges earned during the last successful load() (C07 "new" state). */
  readonly newCodes: ReadonlySet<BadgeCode>;
  readonly loadStatus: LoadStatus;
  readonly lastError: BadgesError | null;
}

export interface BadgesState extends BadgesData {
  /**
   * Recomputes the badges and reads the check-ins. Call it on every screen
   * focus – that is how a new check-in or event package shows up.
   * Data of the same user stays visible meanwhile and after an error.
   */
  load(userId: string): Promise<boolean>;
  /** Back to the initial state; late responses of earlier calls are dropped. */
  reset(): void;
}

export type BadgesStore = ReturnType<typeof createBadgesStore>;

const initialBadgesData = (): BadgesData => ({
  userId: null,
  badges: [],
  checkIns: [],
  newCodes: new Set<BadgeCode>(),
  loadStatus: "idle",
  lastError: null,
});

/** Newest first, invalid dates last; never throws. Exported for tests. */
export function sortCheckInsNewestFirst(
  checkIns: readonly CheckIn[],
): readonly CheckIn[] {
  return checkIns
    .map((checkIn) => ({ checkIn, at: Date.parse(checkIn.createdAt) }))
    .sort((a, b) => {
      const aValid = !Number.isNaN(a.at);
      const bValid = !Number.isNaN(b.at);
      if (aValid && bValid) return b.at - a.at;
      if (aValid) return -1;
      if (bValid) return 1;
      return 0;
    })
    .map(({ checkIn }) => checkIn);
}

/**
 * A badge is new when the use case saved it during this load: its earnedAt is
 * not older than the moment load() started. An invalid earnedAt is not new.
 */
function newlyEarnedCodes(
  badges: readonly Badge[],
  startedAt: number,
): ReadonlySet<BadgeCode> {
  const codes = new Set<BadgeCode>();
  for (const badge of badges) {
    if (!badge.earned || badge.earnedAt === null) continue;
    const earnedAt = Date.parse(badge.earnedAt);
    if (!Number.isNaN(earnedAt) && earnedAt >= startedAt) codes.add(badge.code);
  }
  return codes;
}

/**
 * Badges of the signed-in user and their check-ins (S09). Separate from
 * checkInStore: badges also depend on the downloaded event package.
 * User data – reset on logout.
 */
export function createBadgesStore(deps: BadgesStoreDeps) {
  // Guards against an older load() overwriting a newer one.
  let loadToken = 0;

  return createStore<BadgesState>()((set, get) => ({
    ...initialBadgesData(),

    async load(userId) {
      const token = ++loadToken;
      if (get().userId !== userId) {
        set({ ...initialBadgesData(), userId });
      }
      set({ loadStatus: "loading", lastError: null });
      // Taken before the use case runs, so badges it saves now count as new.
      const startedAt = deps.now();
      try {
        const [badges, checkIns] = await Promise.all([
          deps.getBadges.execute({ userId }),
          deps.loadCheckIns(userId),
        ]);
        if (token !== loadToken) return false;
        set({
          badges,
          checkIns: sortCheckInsNewestFirst(checkIns),
          newCodes: newlyEarnedCodes(badges, startedAt),
          loadStatus: "ready",
        });
        return true;
      } catch {
        if (token !== loadToken) return false;
        // Data of the same user stays on screen.
        set({ loadStatus: "error", lastError: { kind: "loadFailed" } });
        return false;
      }
    },

    reset() {
      loadToken += 1;
      set(initialBadgesData());
    },
  }));
}

/** Number of earned badges (the "3 z 6" counter; the total is badges.length). */
export const selectEarnedCount = (state: Pick<BadgesState, "badges">): number => {
  let count = 0;
  for (const badge of state.badges) if (badge.earned) count += 1;
  return count;
};

export const selectIsBadgeNew =
  (code: BadgeCode) =>
  (state: Pick<BadgesState, "newCodes">): boolean =>
    state.newCodes.has(code);
