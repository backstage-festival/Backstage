import type { FestivalEvent } from "@/domain/entities/Event";
import type { PackageProgress } from "@/store/dataPackStore";

import { abortableDownload, packageInfoOf } from "../storeDeps";

jest.mock("@/infrastructure/storage/database", () => ({ getDb: jest.fn() }));
jest.mock("@/infrastructure/api/supabaseClient", () => ({
  getSupabase: jest.fn(),
}));
jest.mock("@react-native-community/netinfo", () => ({
  fetch: jest.fn(),
  addEventListener: jest.fn(),
}));

const progress = (step: PackageProgress["step"], completed: number) => ({
  step,
  completed,
  total: 6,
});

describe("abortableDownload", () => {
  it("passes every step through when nothing aborts", async () => {
    const onProgress = jest.fn();
    const download = abortableDownload(async (_eventId, report) => {
      report(progress("weather", 5));
      report(progress("saving", 6));
    });

    await download("event-1", onProgress, new AbortController().signal);

    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  it("does not start when the signal is already aborted", async () => {
    const inner = jest.fn();
    const controller = new AbortController();
    controller.abort();

    await expect(
      abortableDownload(inner)("event-1", jest.fn(), controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(inner).not.toHaveBeenCalled();
  });

  it("stops before the transaction when aborted during a step", async () => {
    const controller = new AbortController();
    const save = jest.fn();
    const download = abortableDownload(async (_eventId, report) => {
      controller.abort();
      report(progress("weather", 5));
      save();
    });

    await expect(
      download("event-1", jest.fn(), controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(save).not.toHaveBeenCalled();
  });

  it("ignores an abort that comes after the package is saved", async () => {
    const controller = new AbortController();
    const onProgress = jest.fn();
    const download = abortableDownload(async (_eventId, report) => {
      controller.abort();
      report(progress("saving", 6));
    });

    await expect(
      download("event-1", onProgress, controller.signal),
    ).resolves.toBeUndefined();
    expect(onProgress).toHaveBeenCalledWith(progress("saving", 6));
  });
});

describe("packageInfoOf", () => {
  const event: FestivalEvent = {
    id: "event-1",
    name: "Stocznia Sound 2027",
    startsAt: "2027-07-02T12:00:00Z",
    endsAt: "2027-07-05T00:00:00Z",
    downloadedAt: "2027-07-01T18:00:00Z",
  };

  it("reads downloadedAt of the current event", () => {
    expect(packageInfoOf(event, "event-1")).toEqual({
      downloadedAt: "2027-07-01T18:00:00Z",
      stale: false,
    });
  });

  it("treats another event or no event as never downloaded", () => {
    expect(packageInfoOf(event, "other")).toEqual({
      downloadedAt: null,
      stale: false,
    });
    expect(packageInfoOf(null, "event-1")).toEqual({
      downloadedAt: null,
      stale: false,
    });
  });
});
