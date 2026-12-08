import type { BadgeCode, EarnedBadge } from "../../../domain/entities/Badge";
import type { IsoDateString } from "../../../domain/entities/common";
import type { IBadgeRepository } from "../../../domain/repositories/IBadgeRepository";
import { getDb } from "../database";

interface EarnedBadgeRow {
  code: BadgeCode;
  earned_at: string;
}

export class SqliteBadgeRepository implements IBadgeRepository {
  async getEarned(userId: string): Promise<readonly EarnedBadge[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<EarnedBadgeRow>(
      `SELECT b.code, ub.earned_at
       FROM user_badges ub
       JOIN badges b ON b.id = ub.badge_id
       WHERE ub.user_id = ? AND ub.earned_at IS NOT NULL
       ORDER BY ub.earned_at`,
      [userId],
    );
    return rows.map((row) => ({ code: row.code, earnedAt: row.earned_at }));
  }

  async saveEarned(
    userId: string,
    code: BadgeCode,
    earnedAt: IsoDateString,
  ): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO user_badges (user_id, badge_id, progress, earned_at)
       SELECT ?, id, goal, ? FROM badges WHERE code = ?
       ON CONFLICT (user_id, badge_id) DO UPDATE SET
         progress = excluded.progress,
         earned_at = excluded.earned_at
       WHERE user_badges.earned_at IS NULL`,
      [userId, earnedAt, code],
    );
  }
}
