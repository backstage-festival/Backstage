import { leaveNowTextLabel, type LeaveNowTextInput } from "../leaveNowText";

const input = (overrides: Partial<LeaveNowTextInput> = {}): LeaveNowTextInput => ({
  minutes: 12,
  stageName: "Główna",
  artist: "Wilga i Fale",
  time: "20:15",
  distanceM: 450,
  mode: "soundAndVibration",
  ...overrides,
});

describe("leaveNowTextLabel (C02: nadtytuł → tytuł → szczegóły)", () => {
  it("reads the three texts as full sentences, in the visible order", () => {
    expect(leaveNowTextLabel(input())).toBe(
      "Za 12 minut, scena Główna. Wyjdź teraz. Wilga i Fale, początek o 20:15, 450 metrów stąd.",
    );
  });

  it("vibrationOnly: the tag comes between the eyebrow and the title, as on screen", () => {
    expect(leaveNowTextLabel(input({ mode: "vibrationOnly" }))).toBe(
      "Za 12 minut, scena Główna. Tylko wibracja. Wyjdź teraz. Wilga i Fale, początek o 20:15, 450 metrów stąd.",
    );
  });

  it("without GPS: no distance sentence", () => {
    expect(leaveNowTextLabel(input({ distanceM: null }))).toBe(
      "Za 12 minut, scena Główna. Wyjdź teraz. Wilga i Fale, początek o 20:15.",
    );
  });

  it("declines minutes and metres", () => {
    expect(leaveNowTextLabel(input({ minutes: 1, distanceM: 1 }))).toBe(
      "Za 1 minutę, scena Główna. Wyjdź teraz. Wilga i Fale, początek o 20:15, 1 metr stąd.",
    );
    expect(leaveNowTextLabel(input({ minutes: 3, distanceM: 22 }))).toMatch(/^Za 3 minuty,.* 22 metry stąd\.$/);
  });
});

describe("leaveNowAlertData carries the text label (Plan slot and S10 preview)", () => {
  // Imported here: the hook module pulls in the stores, the pure label above does not.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { leaveNowAlertData } = require("../useLeaveNowAlert") as typeof import("../useLeaveNowAlert");
  const startsAt = "2027-07-02T20:15:00+02:00";

  it("sound and vibration", () => {
    const data = leaveNowAlertData("Wilga i Fale", "Główna", startsAt, 12, 450, { mode: "soundAndVibration", snoozeMinutes: 5 });
    expect(data.textLabel).toBe("Za 12 minut, scena Główna. Wyjdź teraz. Wilga i Fale, początek o 20:15, 450 metrów stąd.");
  });

  it("without GPS (null distance) the label ends after the start time", () => {
    const data = leaveNowAlertData("Wilga i Fale", "Główna", startsAt, 12, null, { mode: "soundAndVibration", snoozeMinutes: 5 });
    expect(data.textLabel).toBe("Za 12 minut, scena Główna. Wyjdź teraz. Wilga i Fale, początek o 20:15.");
  });

  it("vibrationOnly adds the tag", () => {
    const data = leaveNowAlertData("Wilga i Fale", "Główna", startsAt, 12, 450, { mode: "vibrationOnly", snoozeMinutes: 5 });
    expect(data.textLabel).toContain("Tylko wibracja. Wyjdź teraz.");
  });
});
