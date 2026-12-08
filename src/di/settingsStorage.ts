/**
 * S10 settings in SQLite (user_settings). Lives in src/di, not in
 * src/infrastructure, because AccessibilitySettings is a store type –
 * infrastructure must not import from src/store.
 */
import { getDb } from "@/infrastructure/storage/database";
import {
  type AccessibilitySettings,
  DEFAULT_SETTINGS,
  type SettingKey,
  type SettingsStoreDeps,
  withSetting,
} from "@/store/settingsStore";
import type { TextSizeSetting } from "@/theme/theme";

interface SettingsRow {
  high_contrast: number;
  cvd_patterns: number;
  text_scale: number;
  reduce_motion: number;
  reduce_motion_follows_system: number;
  leave_alert_mode: AccessibilitySettings["leaveNowAlerts"];
  snooze_minutes: AccessibilitySettings["snoozeMinutes"];
}

type ColumnValue = readonly [column: string, value: number | string];

const TEXT_SCALE: Readonly<Record<TextSizeSetting, number>> = {
  standard: 100,
  large: 150,
  xlarge: 200,
};

function textSizeFromScale(scale: number): TextSizeSetting {
  if (scale === TEXT_SCALE.xlarge) return "xlarge";
  if (scale === TEXT_SCALE.large) return "large";
  return "standard";
}

export function rowToSettings(row: SettingsRow): AccessibilitySettings {
  return {
    highContrast: row.high_contrast === 1,
    colorVisionMode: row.cvd_patterns === 1,
    textSize: textSizeFromScale(row.text_scale),
    reduceMotion:
      row.reduce_motion_follows_system === 1 ? null : row.reduce_motion === 1,
    leaveNowAlerts: row.leave_alert_mode,
    snoozeMinutes: row.snooze_minutes,
  };
}

/** Columns for one key – a fixed list, so no user text ever reaches the SQL. */
export function columnsFor(
  key: SettingKey,
  settings: AccessibilitySettings,
): readonly ColumnValue[] {
  switch (key) {
    case "highContrast":
      return [["high_contrast", settings.highContrast ? 1 : 0]];
    case "colorVisionMode":
      return [["cvd_patterns", settings.colorVisionMode ? 1 : 0]];
    case "textSize":
      return [["text_scale", TEXT_SCALE[settings.textSize]]];
    case "reduceMotion":
      return [
        ["reduce_motion", settings.reduceMotion === true ? 1 : 0],
        [
          "reduce_motion_follows_system",
          settings.reduceMotion === null ? 1 : 0,
        ],
      ];
    case "leaveNowAlerts":
      return [["leave_alert_mode", settings.leaveNowAlerts]];
    case "snoozeMinutes":
      return [["snooze_minutes", settings.snoozeMinutes]];
  }
}

export const settingsStorage: SettingsStoreDeps = {
  loadSettings: async (userId) => {
    const db = await getDb();
    const row = await db.getFirstAsync<SettingsRow>(
      `SELECT high_contrast, cvd_patterns, text_scale, reduce_motion,
              reduce_motion_follows_system, leave_alert_mode, snooze_minutes
       FROM user_settings WHERE user_id = ?`,
      [userId],
    );
    return row === null ? null : rowToSettings(row);
  },

  saveSetting: async (userId, key, value) => {
    const columns = columnsFor(key, withSetting(DEFAULT_SETTINGS, key, value));
    const assignments = columns.map(([column]) => `${column} = ?`).join(", ");
    const now = new Date().toISOString();
    const db = await getDb();

    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync(
        `INSERT INTO user_settings (user_id, updated_at) VALUES (?, ?)
         ON CONFLICT (user_id) DO NOTHING`,
        [userId, now],
      );
      await txn.runAsync(
        `UPDATE user_settings SET ${assignments}, updated_at = ? WHERE user_id = ?`,
        [...columns.map(([, columnValue]) => columnValue), now, userId],
      );
    });
  },
};
