import { SqliteBadgeRepository } from "../SqliteBadgeRepository";

const mockDb = {
  getAllAsync: jest.fn(),
  runAsync: jest.fn(),
};

jest.mock("../../database", () => ({
  getDb: async () => mockDb,
}));

describe("SqliteBadgeRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("getEarned returns only earned badges of the user", async () => {
    mockDb.getAllAsync.mockResolvedValue([
      { code: "prepared", earned_at: "2027-07-01T18:00:00Z" },
    ]);
    const repo = new SqliteBadgeRepository();

    const badges = await repo.getEarned("user-1");

    expect(mockDb.getAllAsync).toHaveBeenCalledWith(
      expect.stringContaining("ub.earned_at IS NOT NULL"),
      ["user-1"],
    );
    expect(badges).toEqual([
      { code: "prepared", earnedAt: "2027-07-01T18:00:00Z" },
    ]);
  });

  it("saveEarned keeps the first earnedAt (idempotent upsert)", async () => {
    mockDb.runAsync.mockResolvedValue({ changes: 1 });
    const repo = new SqliteBadgeRepository();

    await repo.saveEarned("user-1", "night_owl", "2027-07-02T22:40:00Z");

    expect(mockDb.runAsync).toHaveBeenCalledWith(
      expect.stringContaining("WHERE user_badges.earned_at IS NULL"),
      ["user-1", "2027-07-02T22:40:00Z", "night_owl"],
    );
  });
});
