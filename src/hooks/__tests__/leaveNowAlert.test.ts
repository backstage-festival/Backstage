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
const leaveIn = (minutes: number, distanceMeters: number | null = 431.6) => ({
  concert,
  stage,
  distanceMeters,
  status: minutes > 0 ? ("wait" as const) : ("leave_now" as const),
  secondsUntilLeave: minutes * 60,
});

describe("leaveNowAlertFor", () => {
  it("counts the minutes until leaving, with the GPS distance", () => {
    const alert = leaveNowAlertFor(leaveIn(12), settings);

    expect(alert?.eyebrow).toBe("Za 12 min · Scena Główna");
    expect(alert?.meta).toContain("432 m");
    expect(alert?.canSnooze).toBe(true);
  });

  it("shows nothing more than 15 minutes before the leave time", () => {
    expect(leaveNowAlertFor(leaveIn(16), settings)).toBeNull();
    expect(leaveNowAlertFor(leaveIn(15), settings)).not.toBeNull();
  });

  it("says „Teraz” when it is time to leave", () => {
    const alert = leaveNowAlertFor(leaveIn(0), settings);

    expect(alert?.eyebrow).toBe("Teraz · Scena Główna");
    expect(alert?.announcement.startsWith("Wyjdź teraz.")).toBe(true);
  });

  it("disappears once it is too late to make it", () => {
    expect(
      leaveNowAlertFor({ ...leaveIn(0), status: "too_late" }, settings),
    ).toBeNull();
  });

  it("still shows without GPS, just without the distance", () => {
    const alert = leaveNowAlertFor(leaveIn(8, null), settings);

    expect(alert?.meta).toBe("Neon Tide · 18:00");
    expect(alert?.announcement).not.toContain("metr");
  });

  it("disables snooze when less time is left than the snooze length", () => {
    expect(leaveNowAlertFor(leaveIn(3), settings)?.canSnooze).toBe(false);
  });

  it("shows nothing without a next concert", () => {
    expect(leaveNowAlertFor(null, settings)).toBeNull();
  });
});
