import { failNextWrite, withWriteSwitch } from "../devSwitches";

class FakeRepository {
  saved: string[] = [];

  async save(item: string): Promise<void> {
    this.saved.push(item);
  }

  async getAll(): Promise<readonly string[]> {
    return this.saved;
  }
}

describe("withWriteSwitch", () => {
  it("passes writes and reads through when the switch is not armed", async () => {
    const repo = withWriteSwitch(new FakeRepository(), ["save"]);

    await repo.save("a");

    await expect(repo.getAll()).resolves.toEqual(["a"]);
  });

  it("fails the next write once, then works again", async () => {
    const repo = withWriteSwitch(new FakeRepository(), ["save"]);
    failNextWrite();

    await expect(repo.save("a")).rejects.toThrow("Write failed (demo switch).");
    await repo.save("b");

    await expect(repo.getAll()).resolves.toEqual(["b"]);
  });

  it("never fails a read, even when armed", async () => {
    const repo = withWriteSwitch(new FakeRepository(), ["save"]);
    failNextWrite();

    await expect(repo.getAll()).resolves.toEqual([]);
    await expect(repo.save("a")).rejects.toThrow();
  });
});
