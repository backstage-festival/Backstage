import { type ConnectionBarSource, toConnectionBarProps } from "../connectionBarView";

const source = (overrides: Partial<ConnectionBarSource> = {}): ConnectionBarSource => ({
  online: true,
  messagesSyncing: false,
  queued: 0,
  hasData: true,
  downloadedAt: "2027-07-02T14:05:00+02:00",
  datasetProgress: null,
  ...overrides,
});

describe("toConnectionBarProps", () => {
  it("online without syncing: synced time, messages kind by default", () => {
    expect(toConnectionBarProps(source())).toEqual({ state: "online", detail: "Zsynchr. 14:05", compactDetail: "14:05", queued: 0 });
  });

  it("dataset download: syncing with kind datasets and 2/5 progress (E02b)", () => {
    expect(toConnectionBarProps(source({ datasetProgress: { done: 2, total: 5 } }))).toEqual({
      state: "syncing",
      detail: "Zsynchr. 14:05",
      compactDetail: "14:05",
      queued: 0,
      syncKind: "datasets",
      syncProgress: { done: 2, total: 5 },
    });
  });

  it("the dataset download wins over sending messages", () => {
    const props = toConnectionBarProps(
      source({ messagesSyncing: true, queued: 3, datasetProgress: { done: 1, total: 5 } }),
    );
    expect(props).toMatchObject({ state: "syncing", syncKind: "datasets", syncProgress: { done: 1, total: 5 } });
  });

  it("sending messages alone keeps the old bar (no syncKind)", () => {
    const props = toConnectionBarProps(source({ messagesSyncing: true, queued: 3 }));
    expect(props).toEqual({ state: "syncing", detail: "Zsynchr. 14:05", compactDetail: "14:05", queued: 3 });
  });

  it("offline: never syncing, even mid-download", () => {
    expect(toConnectionBarProps(source({ online: false, datasetProgress: { done: 2, total: 5 } }))).toEqual({
      state: "offline",
      detail: "Dane z 14:05",
      compactDetail: "14:05",
      queued: 0,
    });
  });

  it("unknown network (null) still shows the download", () => {
    expect(toConnectionBarProps(source({ online: null, datasetProgress: { done: 0, total: 5 } })).state).toBe(
      "syncing",
    );
  });

  it("no line-up on the phone and nothing syncing: noData", () => {
    expect(toConnectionBarProps(source({ hasData: false, downloadedAt: null }))).toEqual({
      state: "noData",
      detail: "Brak pobranych danych",
      compactDetail: "Brak danych",
      queued: 0,
    });
  });

  it("the download shows even without a line-up (hasData only from lineupStore)", () => {
    expect(
      toConnectionBarProps(source({ hasData: false, downloadedAt: null, datasetProgress: { done: 0, total: 5 } })),
    ).toMatchObject({ state: "syncing", syncKind: "datasets", detail: "Brak pobranych danych" });
  });
});
