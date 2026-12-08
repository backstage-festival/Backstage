import { DEFAULT_SETTINGS } from "@/store/settingsStore";

import { columnsFor, rowToSettings, settingsStorage } from "../settingsStorage";

const mockTxn = { runAsync: jest.fn() };
const mockDb = {
  getFirstAsync: jest.fn(),
  withExclusiveTransactionAsync: jest.fn(
    async (task: (txn: typeof mockTxn) => Promise<void>) => task(mockTxn),
  ),
};

jest.mock("@/infrastructure/storage/database", () => ({
  getDb: async () => mockDb,
}));

const row = {
  high_contrast: 1,
  cvd_patterns: 0,
  text_scale: 150,
  reduce_motion: 0,
  reduce_motion_follows_system: 1,
  leave_alert_mode: "vibrate" as const,
  snooze_minutes: 10 as const,
};

describe("settingsStorage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("maps a row to settings; follows_system = 1 means reduceMotion null", () => {
    expect(rowToSettings(row)).toEqual({
      highContrast: true,
      colorVisionMode: false,
      textSize: "large",
      reduceMotion: null,
      leaveNowAlerts: "vibrate",
      snoozeMinutes: 10,
    });
    expect(
      rowToSettings({
        ...row,
        reduce_motion: 1,
        reduce_motion_follows_system: 0,
      }).reduceMotion,
    ).toBe(true);
  });

  it("returns null when the user has no saved row yet", async () => {
    mockDb.getFirstAsync.mockResolvedValue(null);

    await expect(settingsStorage.loadSettings("user-1")).resolves.toBeNull();
  });

  it("writes only the columns of one key, in one transaction", async () => {
    await settingsStorage.saveSetting("user-1", "textSize", "xlarge");

    expect(mockDb.withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
    expect(mockTxn.runAsync).toHaveBeenNthCalledWith(
      2,
      "UPDATE user_settings SET text_scale = ?, updated_at = ? WHERE user_id = ?",
      [200, expect.any(String), "user-1"],
    );
  });

  it("stores 'follow the system' as two columns for reduceMotion", () => {
    expect(columnsFor("reduceMotion", DEFAULT_SETTINGS)).toEqual([
      ["reduce_motion", 0],
      ["reduce_motion_follows_system", 1],
    ]);
    expect(
      columnsFor("reduceMotion", { ...DEFAULT_SETTINGS, reduceMotion: true }),
    ).toEqual([
      ["reduce_motion", 1],
      ["reduce_motion_follows_system", 0],
    ]);
  });
});
