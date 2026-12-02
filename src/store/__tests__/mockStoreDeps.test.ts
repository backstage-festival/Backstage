import { demoNow } from "@/mocks/demoData";
import { mockCurrentUserId, mockEvent } from "@/mocks/mockData";
import {
  failNextWrite,
  MOCK_DELAY_MS,
  mockBadgesDeps,
  mockCheckInDeps,
  mockMessageDeps,
  mockScheduleDeps,
} from "@/mocks/mockStoreDeps";

import { createCheckInStore } from "../checkInStore";
import { createMessageStore } from "../messageStore";
import { createScheduleStore, selectIsPlanned } from "../scheduleStore";

/** Runs an action while advancing the mock delay timers. */
async function settle<T>(action: Promise<T>): Promise<T> {
  await jest.advanceTimersByTimeAsync(MOCK_DELAY_MS * 4);
  return action;
}

describe("mock store deps (demo wiring)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // After every mock message (latest 21:48), so a new message sorts last.
    jest.setSystemTime(new Date("2027-07-02T22:00:00+02:00"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("detects a real conflict and rolls back after failNextWrite()", async () => {
    const store = createScheduleStore(mockScheduleDeps);
    await settle(store.getState().load(mockCurrentUserId, mockEvent.id));
    expect(selectIsPlanned("c-wilga-i-fale")(store.getState())).toBe(true);

    // Sodium b2b Ostra overlaps Hanna Sieradz from the mock plan.
    await expect(
      settle(store.getState().add("c-sodium-b2b-ostra")),
    ).resolves.toBe(false);
    expect(store.getState().lastError).toMatchObject({ kind: "conflict" });

    failNextWrite();
    const adding = store.getState().add("c-biala-goraczka");
    expect(selectIsPlanned("c-biala-goraczka")(store.getState())).toBe(true);
    await expect(settle(adding)).resolves.toBe(false);
    expect(selectIsPlanned("c-biala-goraczka")(store.getState())).toBe(false);
  });

  it("queues a message through the real use case", async () => {
    const store = createMessageStore(mockMessageDeps);
    await settle(store.getState().load("crew-mewy"));
    const before = store.getState().messages.length;

    await expect(
      settle(store.getState().send("  Jestem pod S1  ", mockCurrentUserId)),
    ).resolves.toBe(true);

    // The use case normalizes the body and assigns the real id.
    const last = store.getState().messages.at(-1);
    expect(last?.body).toBe("Jestem pod S1");
    expect(last?.id.startsWith("local-")).toBe(false);
    expect(store.getState().messages.length).toBe(before + 1);
  });

  it("counts a check-in for the badges right away and keeps earnedAt", async () => {
    // Own user: the in-memory check-ins and badges live for the whole file.
    const userId = "u-badges-demo";
    const checkInStore = createCheckInStore(mockCheckInDeps);
    const threeStages = async () => {
      const badges = await settle(mockBadgesDeps.getBadges.execute({ userId }));
      return badges.find((b) => b.code === "three_stages");
    };

    await settle(checkInStore.getState().checkIn(userId, mockEvent.id, "c-biala-goraczka")); // s1
    expect(await threeStages()).toMatchObject({ progress: 1, earned: false, earnedAt: null });

    await settle(checkInStore.getState().checkIn(userId, mockEvent.id, "c-bursztyn-trio")); // s2
    await settle(checkInStore.getState().checkIn(userId, mockEvent.id, "c-sodium-b2b-ostra")); // s3
    const before = Date.now();
    const earned = await threeStages();
    expect(earned).toMatchObject({ progress: 3, earned: true });
    expect(Date.parse(earned?.earnedAt ?? "")).toBeGreaterThanOrEqual(before);

    jest.advanceTimersByTime(60_000);
    // Saved in the repository: the next call returns the first earnedAt.
    expect((await threeStages())?.earnedAt).toBe(earned?.earnedAt);
  });

  it("seeds two demo check-ins of the mock user (S1, S2) in the past of the demo clock", async () => {
    const seeded = await settle(mockCheckInDeps.loadCheckIns(mockCurrentUserId));

    expect(seeded.map((c) => c.concertId)).toEqual(["c-biala-goraczka", "c-bursztyn-trio"]);
    for (const checkIn of seeded) expect(Date.parse(checkIn.createdAt)).toBeLessThanOrEqual(demoNow);
    const badges = await settle(mockBadgesDeps.getBadges.execute({ userId: mockCurrentUserId }));
    expect(badges.find((b) => b.code === "three_stages")).toMatchObject({ progress: 2, earned: false });
  });
});
