import {
  type DataPackData,
  type DatasetEntry,
  type DatasetKind,
  PACKAGE_ROWS,
  rowsDuring,
} from "@/store/dataPackStore";
import { strings } from "@/strings";
import type { DatasetRowState } from "@/types/components";

import {
  type AnnouncementSnapshot,
  type PrepareVariant,
  announcementSnapshot,
  buildPrepareView,
  prepareAction,
  prepareAnnouncement,
  prepareBanner,
  prepareVariant,
  progressSummary,
  readyCard,
  shortDay,
  toDatasetRow,
  whenLabel,
} from "../prepareRows";

const NOW = new Date("2027-07-02T14:10:00+02:00");
const TODAY_1402 = "2027-07-02T14:02:00+02:00";
const OLD = "2027-06-28T19:12:00+02:00";
const SEP = strings.common.separator;

const KINDS: readonly DatasetKind[] = PACKAGE_ROWS.map((row) => row.kind);
const all = (state: DatasetRowState): readonly DatasetEntry[] => KINDS.map((kind) => ({ kind, state }));
const entry = (kind: DatasetKind, state: DatasetRowState): DatasetEntry => ({ kind, state });

const data = (
  datasets: readonly DatasetEntry[],
  overrides: Partial<Omit<DataPackData, "datasets">> = {},
): DataPackData => ({
  eventId: "e",
  phase: "idle",
  datasets,
  downloadedAt: null,
  stale: false,
  saving: false,
  lastError: null,
  autoStartArmed: false,
  ...overrides,
});

/** E02a: package from 28.06, 19:12, stale. */
const e02a = () => data(all("stale"), { downloadedAt: OLD, stale: true });
/** E02c: package saved today 14:02. */
const e02c = () => data(all("done"), { phase: "done", downloadedAt: TODAY_1402 });
/** E10d: dropped at departures, rows back to E02a. */
const e10d = (kind: "network" | "unknown" = "network", downloadedAt: string | null = OLD) =>
  data(downloadedAt === null ? all("missing") : all("stale"), {
    phase: "failed",
    downloadedAt,
    stale: downloadedAt !== null,
    lastError: { kind, failedRow: "departures" },
  });
const downloading = (lastStep: Parameters<typeof rowsDuring>[0], saving = false) =>
  data(rowsDuring(lastStep), { phase: "downloading", downloadedAt: OLD, stale: true, saving });

describe("dates", () => {
  it("formats today and other days in Europe/Warsaw", () => {
    expect(whenLabel(TODAY_1402, NOW)).toBe("dziś 14:02");
    expect(whenLabel(OLD, NOW)).toBe("28.06, 19:12");
    expect(shortDay("2027-07-04T23:59:59+02:00")).toBe("4.07");
    expect(whenLabel("nope", NOW)).toBe("–");
  });
});

describe("toDatasetRow", () => {
  const row = (kind: DatasetKind, state: DatasetRowState, variant: PrepareVariant = "start", at: string | null = OLD) =>
    toDatasetRow(entry(kind, state), variant, at, NOW);

  it("missing: „nie pobrano”, with the timetable / forecast extra", () => {
    expect(row("lineup", "missing", "start", null)).toMatchObject({
      key: "lineup",
      name: "Line-up",
      icon: "plan",
      meta: "nie pobrano",
      accessibilityLabel: "Line-up, nie pobrano",
    });
    expect(row("departures", "missing", "start", null).meta).toBe(`rozkład 2–4.07${SEP}nie pobrano`);
    expect(row("weather", "missing", "start", null).meta).toBe(`prognoza 3 dni${SEP}nie pobrano`);
  });

  it("stale: „pobrano 28.06, 19:12” (E02a)", () => {
    expect(row("stops", "stale")).toMatchObject({
      meta: "pobrano 28.06, 19:12",
      accessibilityLabel: "Przystanki, stare dane, pobrano 28.06, 19:12",
    });
  });

  it("waiting: only the extra, if any", () => {
    expect(row("stops", "waiting", "downloading").meta).toBe("");
    expect(row("departures", "waiting", "downloading")).toMatchObject({
      meta: "rozkład 2–4.07",
      accessibilityLabel: "Odjazdy, rozkład 2–4.07, czeka",
    });
  });

  it("downloading: „pobieranie…”", () => {
    expect(row("departures", "downloading", "downloading")).toMatchObject({
      meta: "pobieranie…",
      accessibilityLabel: "Odjazdy, pobieranie",
    });
  });

  it("done: „pobrano” before the save, „dziś 14:02” in done / failed, „pobrano dziś 14:02” elsewhere", () => {
    expect(toDatasetRow(entry("lineup", "done"), "downloading", OLD, NOW).meta).toBe("pobrano");
    expect(toDatasetRow(entry("lineup", "done"), "done", TODAY_1402, NOW)).toMatchObject({
      meta: "dziś 14:02",
      accessibilityLabel: "Line-up, pobrano dziś 14:02",
    });
    expect(toDatasetRow(entry("lineup", "done"), "failed", TODAY_1402, NOW).meta).toBe("dziś 14:02");
    expect(toDatasetRow(entry("lineup", "done"), "offline", TODAY_1402, NOW).meta).toBe("pobrano dziś 14:02");
    expect(toDatasetRow(entry("lineup", "done"), "done", null, NOW).meta).toBe("pobrano");
  });

  it("failed (C13 state, not set by the store): „błąd”", () => {
    expect(row("stops", "failed").meta).toBe("błąd");
  });

  it("uses the E02 icons", () => {
    expect(KINDS.map((kind) => row(kind, "missing").icon)).toEqual(["plan", "pin", "return", "weather"]);
  });

  it("has no sizes, percents or estimates", () => {
    const props = row("departures", "downloading", "downloading");
    expect(props).not.toHaveProperty("progress");
    expect(props).not.toHaveProperty("percent");
    expect(props).not.toHaveProperty("metaTail");
    expect(props.meta).not.toMatch(/MB|%/);
  });
});

describe("prepareVariant", () => {
  it("is loading without rows", () => {
    expect(prepareVariant(data([]), true)).toBe("loading");
  });

  it("downloading wins over everything, also while saving with every row done", () => {
    expect(prepareVariant(downloading("weather", true), false)).toBe("downloading");
  });

  it("failed wins over done and offline (E10d)", () => {
    expect(prepareVariant(e10d(), false)).toBe("failed");
    expect(prepareVariant({ ...e02c(), phase: "failed", lastError: { kind: "network", failedRow: null } }, true)).toBe(
      "failed",
    );
  });

  it("keeps failed while a reload keeps the download error", () => {
    expect(prepareVariant({ ...e10d(), phase: "loading" }, true)).toBe("failed");
  });

  it("done when every row is done", () => {
    expect(prepareVariant(e02c(), false)).toBe("done");
  });

  it("offline, otherwise start; unknown network is not offline", () => {
    expect(prepareVariant(e02a(), false)).toBe("offline");
    expect(prepareVariant(e02a(), null)).toBe("start");
    expect(prepareVariant(e02a(), true)).toBe("start");
  });
});

describe("progressSummary", () => {
  it("start / done: „Zbiory · 4” without sizes", () => {
    expect(progressSummary(e02a(), "start")).toEqual({ label: "Zbiory · 4", accessibilityLabel: "4 zbiory" });
    expect(progressSummary(e02c(), "done").label).toBe("Zbiory · 4");
  });

  it("downloading: „2 z 4 gotowe”, then „Zapisywanie…”", () => {
    expect(progressSummary(downloading("stops"), "downloading").label).toBe("2 z 4 gotowe");
    expect(progressSummary(downloading("weather", true), "downloading").label).toBe("Zapisywanie…");
  });

  it("failed: „Nic nie zapisano”", () => {
    expect(progressSummary(e10d(), "failed").label).toBe("Nic nie zapisano");
  });

  it("does not throw on an empty list", () => {
    expect(progressSummary(data([]), "loading").label).toBe("Zbiory · 0");
  });
});

describe("prepareAction", () => {
  it("start: „Pobierz dane wydarzenia” + „Najlepiej przez Wi-Fi”", () => {
    expect(prepareAction(e02a(), "start")).toEqual({
      kind: "start",
      label: "Pobierz dane wydarzenia",
      variant: "primary",
      icon: "download",
      caption: "Najlepiej przez Wi-Fi",
    });
  });

  it("downloading and loading: no button", () => {
    expect(prepareAction(downloading("event"), "downloading")).toBeNull();
    expect(prepareAction(data([]), "loading")).toBeNull();
  });

  it("failed: „Ponów” from the beginning, mentions the previous data only if there is any", () => {
    expect(prepareAction(e10d(), "failed")).toEqual({
      kind: "retry",
      label: "Ponów",
      variant: "primary",
      icon: "sync",
      caption: "Zacznie od początku · działają dane z poprzedniego pobrania",
    });
    expect(prepareAction(e10d("network", null), "failed")?.caption).toBe("Zacznie od początku");
  });

  it("done: „Do planu” with the arrow (E02c)", () => {
    expect(prepareAction(e02c(), "done")).toMatchObject({ kind: "toPlan", label: "Do planu", icon: "arrowRight" });
  });

  it("offline: arm, or disarm with the caption when armed", () => {
    expect(prepareAction(e02a(), "offline")).toEqual({
      kind: "arm",
      label: "Pobierz samo, gdy wróci zasięg",
      variant: "secondary",
      caption: null,
    });
    expect(prepareAction({ ...e02a(), autoStartArmed: true }, "offline")).toEqual({
      kind: "disarm",
      label: "Nie pobieraj samo",
      variant: "secondary",
      caption: "Pobieranie ruszy samo, gdy wróci zasięg",
    });
  });
});

describe("prepareBanner", () => {
  it("network with previous data (E10d)", () => {
    expect(prepareBanner(e10d(), "failed")).toEqual({
      title: "Pobieranie przerwane",
      body: "Połączenie zerwało się przy odjazdach. Nic nie zostało zapisane – działają dane z poprzedniego pobrania.",
      accessibilityLabel:
        "Pobieranie przerwane. Połączenie zerwało się przy odjazdach. Nic nie zostało zapisane – działają dane z poprzedniego pobrania.",
    });
  });

  it("network without previous data: try again when there is signal", () => {
    expect(prepareBanner(e10d("network", null), "failed")?.body).toBe(
      "Połączenie zerwało się przy odjazdach. Nic nie zostało zapisane. Spróbuj ponownie, gdy będzie zasięg.",
    );
  });

  it("unknown: „Coś poszło nie tak przy …”", () => {
    expect(prepareBanner(e10d("unknown"), "failed")?.body).toBe(
      "Coś poszło nie tak przy odjazdach. Nic nie zostało zapisane – działają dane z poprzedniego pobrania.",
    );
    expect(prepareBanner(e10d("unknown", null), "failed")?.body).toBe(
      "Coś poszło nie tak przy odjazdach. Nic nie zostało zapisane. Spróbuj ponownie.",
    );
  });

  it("a failure while saving names the save", () => {
    const saving = { ...e10d(), lastError: { kind: "unknown" as const, failedRow: null } };
    expect(prepareBanner(saving, "failed")?.body).toMatch(/^Coś poszło nie tak przy zapisie danych\./);
  });

  it("is null outside failed or without a download error", () => {
    expect(prepareBanner(e10d(), "start")).toBeNull();
    expect(prepareBanner({ ...e10d(), lastError: { kind: "loadFailed" } }, "failed")).toBeNull();
  });
});

describe("readyCard", () => {
  it("„4/4 zbiorów”, no sizes, „Aktualne na dziś 14:02” (E02c)", () => {
    expect(readyCard(e02c(), "done", NOW)).toEqual({
      band: "4/4 zbiorów",
      title: "Gotowe do pracy offline",
      meta: "Aktualne na dziś 14:02",
      accessibilityLabel: "Gotowe do pracy offline. 4/4 zbiorów. Aktualne na dziś 14:02.",
    });
  });

  it("no meta without a date", () => {
    expect(readyCard({ ...e02c(), downloadedAt: null }, "done", NOW)).toMatchObject({
      meta: "",
      accessibilityLabel: "Gotowe do pracy offline. 4/4 zbiorów.",
    });
  });

  it("is null outside done", () => {
    expect(readyCard(e02a(), "start", NOW)).toBeNull();
  });
});

describe("buildPrepareView", () => {
  it("E02a: start body, rows in PACKAGE_ROWS order", () => {
    const view = buildPrepareView(e02a(), true, NOW);
    expect(view).toMatchObject({ variant: "start", body: strings.prepare.body.start, banner: null, ready: null });
    expect(view.rows.map((r) => r.key)).toEqual(["lineup", "stops", "departures", "weather"]);
  });

  it("E02b: downloading body only, no button and no line in its place", () => {
    const view = buildPrepareView(downloading("event"), true, NOW);
    expect(view).toMatchObject({ variant: "downloading", body: strings.prepare.body.downloading, action: null });
    expect(view).not.toHaveProperty("note");
    expect(view.rows.map((r) => [r.state, r.meta])).toEqual([
      ["done", "pobrano"],
      ["downloading", "pobieranie…"],
      ["waiting", "rozkład 2–4.07"],
      ["waiting", "prognoza 3 dni"],
    ]);
  });

  it("E02c / E10d: no body", () => {
    expect(buildPrepareView(e02c(), true, NOW).body).toBeNull();
    expect(buildPrepareView(e10d(), true, NOW).body).toBeNull();
  });

  it("offline: only the S02 notice", () => {
    expect(buildPrepareView(e02a(), false, NOW)).toMatchObject({
      variant: "offline",
      body: null,
      offline: { eyebrow: "Brak zasięgu", title: "Pobieranie niemożliwe" },
    });
  });

  it("loading: no rows, no action", () => {
    expect(buildPrepareView(data([]), true, NOW)).toMatchObject({ variant: "loading", rows: [], action: null });
  });
});

describe("announcements", () => {
  const snap = (
    variant: AnnouncementSnapshot["variant"],
    doneCount = 0,
    currentKind: DatasetKind | null = null,
    saving = false,
  ): AnnouncementSnapshot => ({ variant, doneCount, total: 4, saving, currentKind });

  it("says nothing on the first look", () => {
    expect(prepareAnnouncement(null, snap("downloading", 0, "lineup"))).toBeNull();
  });

  it("start of the download, not when the modal opens mid-download", () => {
    expect(prepareAnnouncement(snap("start"), snap("downloading", 0, "lineup"))).toBe("Pobieranie rozpoczęte.");
    expect(prepareAnnouncement(snap("failed"), snap("downloading", 0, "lineup"))).toBe("Pobieranie rozpoczęte.");
    expect(prepareAnnouncement(snap("loading"), snap("downloading", 2, "departures"))).toBeNull();
  });

  it("each row done, with the gender of its name", () => {
    expect(prepareAnnouncement(snap("downloading", 0, "lineup"), snap("downloading", 1, "stops"))).toBe(
      "Line-up pobrany. 1 z 4 gotowe.",
    );
    expect(prepareAnnouncement(snap("downloading", 1, "stops"), snap("downloading", 2, "departures"))).toBe(
      "Przystanki pobrane. 2 z 4 gotowe.",
    );
  });

  it("the alerts step does not repeat anything (departures still downloading)", () => {
    expect(prepareAnnouncement(snap("downloading", 2, "departures"), snap("downloading", 2, "departures"))).toBeNull();
  });

  it("the last row and saving come together", () => {
    expect(prepareAnnouncement(snap("downloading", 3, "weather"), snap("downloading", 4, null, true))).toBe(
      "Pogoda pobrana. 4 z 4 gotowe. Zapisywanie danych.",
    );
  });

  it("all done, only after downloading", () => {
    expect(prepareAnnouncement(snap("downloading", 4, null, true), snap("done", 4))).toBe(
      "Wszystkie zbiory pobrane. Gotowe do pracy offline.",
    );
    expect(prepareAnnouncement(snap("loading"), snap("done", 4))).toBeNull();
  });

  it("a failure is not announced (the E10d banner is a live region)", () => {
    expect(prepareAnnouncement(snap("downloading", 2, "departures"), snap("failed"))).toBeNull();
  });

  it("announcementSnapshot reads the row in progress and saving", () => {
    expect(announcementSnapshot(downloading("stops"), "downloading")).toEqual({
      variant: "downloading",
      doneCount: 2,
      total: 4,
      saving: false,
      currentKind: "departures",
    });
    expect(announcementSnapshot(downloading("weather", true), "downloading")).toMatchObject({
      doneCount: 4,
      saving: true,
      currentKind: null,
    });
  });
});
