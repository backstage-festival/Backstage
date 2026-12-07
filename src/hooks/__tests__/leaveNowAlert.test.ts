import type { Concert, Stage } from "@/domain/entities/Event";

import { leaveNowAlertFor } from "../useLeaveNowAlert";

const stage: Stage = {
  id: "s1",
  eventId: "e1",
  name: "Główna",
  location: { latitude: 54.3618, longitude: 18.6469 },
};

const concert: Concert = {
  id: "c1",
  eventId: "e1",
  stageId: "s1",
  artist: "Neon Tide",
  startsAt: "2027-07-02T16:00:00Z",
  endsAt: "2027-07-02T17:00:00Z",
};

const settings = { mode: "soundAndVibration", snoozeMinutes: 5 } as const;
const next = { concert, stage, distanceMeters: 431.6 };
const minutesBefore = (minutes: number) =>
  new Date(Date.parse(concert.startsAt) - minutes * 60_000);

describe("leaveNowAlertFor", () => {
  it("shows the alert 15 minutes before the start, with the GPS distance", () => {
    const alert = leaveNowAlertFor(next, minutesBefore(12), settings);

    expect(alert?.eyebrow).toContain("12");
    expect(alert?.meta).toContain("432 m");
    expect(alert?.canSnooze).toBe(true);
  });

  it("shows nothing more than 15 minutes before or after the start", () => {
    expect(leaveNowAlertFor(next, minutesBefore(16), settings)).toBeNull();
    expect(leaveNowAlertFor(next, minutesBefore(0), settings)).toBeNull();
  });

  it("shows nothing without a next concert (no plan or no GPS)", () => {
    expect(leaveNowAlertFor(null, minutesBefore(5), settings)).toBeNull();
  });

  it("disables snooze when less time is left than the snooze length", () => {
    expect(leaveNowAlertFor(next, minutesBefore(3), settings)?.canSnooze).toBe(
      false,
    );
  });
});
