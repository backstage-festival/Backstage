import {
  type DataPackData,
  type DatasetEntry,
  type DatasetKind,
  isSavingAfter,
  PACKAGE_ROWS,
  PACKAGE_STEPS,
  type PackageStep,
  rowsAfterFailure,
  rowsDuring,
} from "@/store/dataPackStore";
import { strings } from "@/strings";
import type { DatasetRowState } from "@/types/components";

import {
  type AnnouncementSnapshot,
  announcementSnapshot,
  buildPrepareView,
  prepareAction,
  prepareAnnouncement,
  prepareBanner,
  type PrepareVariant,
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
  completedSteps: 0,
  totalSteps: 6,
  lastError: null,
  lastStop: null,
  autoStartArmed: false,
  ...overrides,
});

/** E02a: package from 28.06, 19:12, stale. */
const e02a = () => data(all("stale"), { downloadedAt: OLD, stale: true });
/** E02c: package saved today 14:02. */
const e02c = () => data(all("done"), { phase: "done", downloadedAt: TODAY_1402, completedSteps: 6 });
/** E10d: dropped at departures after 3 of 6 steps, rows back to the package on the phone. */
const e10d = (
  kind: "network" | "unknown" = "network",
  downloadedAt: string | null = OLD,
  failedRow: DatasetKind | null = "departures",
  completedSteps = 3,
): DataPackData => {
  const info = { downloadedAt, stale: downloadedAt !== null };
  const lastError = { kind, failedRow, completedSteps, totalSteps: 6 };
  return data(rowsAfterFailure(info, lastError), { ...info, phase: "failed", completedSteps, lastError });
};
/** „Przerwij” after 3 of 6 steps. */
const stopped = (downloadedAt: string | null = OLD) =>
  data(downloadedAt === null ? all("missing") : all("stale"), {
    phase: "stopped",
    downloadedAt,
    stale: downloadedAt !== null,
    completedSteps: 3,
    lastStop: { completedSteps: 3, totalSteps: 6 },
  });
const downloading = (lastStep: PackageStep | null, downloadedAt: string | null = OLD) =>
  data(rowsDuring(lastStep), {
    phase: "downloading",
    downloadedAt,
    stale: downloadedAt !== null,
    saving: isSavingAfter(lastStep),
    completedSteps: lastStep === null ? 0 : PACKAGE_STEPS.indexOf(lastStep) + 1,
  });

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

  it("downloading: only the extra, as waiting; none without one", () => {
    expect(row("departures", "downloading", "downloading")).toMatchObject({
      meta: "rozkład 2–4.07",
      accessibilityLabel: "Odjazdy, rozkład 2–4.07, pobieranie",
    });
    expect(row("weather", "downloading", "downloading").meta).toBe("prognoza 3 dni");
    expect(row("lineup", "downloading", "downloading")).toMatchObject({
      meta: "",
      accessibilityLabel: "Line-up, pobieranie",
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

  it("failed (E10d, the row the connection dropped at): „nie zapisano”", () => {
    expect(row("departures", "failed", "failed")).toMatchObject({
      state: "failed",
      meta: "nie zapisano",
      accessibilityLabel: "Odjazdy, błąd, nie zapisano",
    });
  });

  it("uses the E02 icons", () => {
    expect(KINDS.map((kind) => row(kind, "missing").icon)).toEqual(["plan", "pin", "return", "weather"]);
  });
});

describe("prepareVariant", () => {
  it("is loading without rows", () => {
    expect(prepareVariant(data([]), true)).toBe("loading");
  });

  it("downloading wins over everything, also while saving with every row done", () => {
    expect(prepareVariant(downloading("weather"), false)).toBe("downloading");
  });

  it("failed wins over done and offline (E10d)", () => {
    expect(prepareVariant(e10d(), false)).toBe("failed");
    expect(prepareVariant({ ...e02c(), phase: "failed", lastError: e10d().lastError }, true)).toBe("failed");
  });

  it("keeps failed while a reload keeps the download error", () => {
    expect(prepareVariant({ ...e10d(), phase: "loading" }, true)).toBe("failed");
  });

  it("done wins over offline and stopped", () => {
    expect(prepareVariant(e02c(), false)).toBe("done");
    expect(prepareVariant({ ...e02c(), phase: "stopped" }, true)).toBe("done");
  });

  it("offline wins over stopped", () => {
    expect(prepareVariant(stopped(), false)).toBe("offline");
  });

  it("stopped, also while a reload keeps lastStop; otherwise start", () => {
    expect(prepareVariant(stopped(), true)).toBe("stopped");
    expect(prepareVariant({ ...stopped(), phase: "loading" }, true)).toBe("stopped");
    expect(prepareVariant(e02a(), null)).toBe("start");
    expect(prepareVariant(e02a(), true)).toBe("start");
  });
});

describe("progressSummary", () => {
  it("start / done: „Zbiory · 4”, no percent, no bar", () => {
    expect(progressSummary(e02a(), "start")).toEqual({
      label: "Zbiory · 4",
      percent: null,
      bar: null,
      accessibilityLabel: "4 zbiory",
    });
    expect(progressSummary(e02c(), "done")).toMatchObject({ label: "Zbiory · 4", bar: null });
  });

  it("downloading: „2 z 4 gotowe” + „33%”, ink bar, one spoken label", () => {
    expect(progressSummary(downloading("stops"), "downloading")).toEqual({
      label: "2 z 4 gotowe",
      percent: "33%",
      bar: { progress: 0.33, tone: "ink" },
      accessibilityLabel: "Pobrano 2 z 4 zbiorów, 33 procent",
    });
  });

  it("before the first step: 0%", () => {
    expect(progressSummary(downloading(null), "downloading")).toMatchObject({
      label: "0 z 4 gotowe",
      percent: "0%",
      bar: { progress: 0, tone: "ink" },
    });
  });

  it("saving: „Zapisywanie…” + „83%”, ink bar", () => {
    expect(progressSummary(downloading("weather"), "downloading")).toEqual({
      label: "Zapisywanie…",
      percent: "83%",
      bar: { progress: 0.83, tone: "ink" },
      accessibilityLabel: "Zapisywanie danych, 83 procent",
    });
  });

  it("failed: „Przerwano przy 50%”, error bar at 50%", () => {
    expect(progressSummary(e10d(), "failed")).toEqual({
      label: "Przerwano przy 50%",
      percent: null,
      bar: { progress: 0.5, tone: "error" },
      accessibilityLabel: "Przerwano przy 50 procent",
    });
  });

  it("failed keeps the error's steps after a reload reset the counters", () => {
    expect(progressSummary({ ...e10d(), completedSteps: 0 }, "failed").label).toBe("Przerwano przy 50%");
  });

  it("stopped: „Przerwano przy 50%”, secondary bar", () => {
    expect(progressSummary(stopped(), "stopped")).toEqual({
      label: "Przerwano przy 50%",
      percent: null,
      bar: { progress: 0.5, tone: "secondary" },
      accessibilityLabel: "Przerwano przy 50 procent",
    });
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

  it("downloading: secondary „Przerwij pobieranie”, mentions the previous data only if there is any", () => {
    expect(prepareAction(downloading("event"), "downloading")).toEqual({
      kind: "stop",
      label: "Przerwij pobieranie",
      variant: "secondary",
      caption: "Przerwanie niczego nie zapisze · działają dane z poprzedniego pobrania",
    });
    expect(prepareAction(downloading("event", null), "downloading")?.caption).toBe("Przerwanie niczego nie zapisze");
  });

  it("stopped: „Pobierz dane wydarzenia” from the beginning", () => {
    expect(prepareAction(stopped(), "stopped")).toEqual({
      kind: "start",
      label: "Pobierz dane wydarzenia",
      variant: "primary",
      icon: "download",
      caption: "Zacznie od początku · najlepiej przez Wi-Fi",
    });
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

  it("loading: no button", () => {
    expect(prepareAction(data([]), "loading")).toBeNull();
  });
});

describe("prepareBanner", () => {
  it("network with previous data (E10d)", () => {
    expect(prepareBanner(e10d(), "failed")).toEqual({
      title: "Pobieranie przerwane",
      body: "Połączenie zerwało się przy odjazdach (50%). Nic nie zostało zapisane – działają dane z poprzedniego pobrania.",
      accessibilityLabel:
        "Pobieranie przerwane. Połączenie zerwało się przy odjazdach (50%). Nic nie zostało zapisane – działają dane z poprzedniego pobrania.",
    });
  });

  it("network without previous data: try again when there is signal", () => {
    expect(prepareBanner(e10d("network", null), "failed")?.body).toBe(
      "Połączenie zerwało się przy odjazdach (50%). Nic nie zostało zapisane. Spróbuj ponownie, gdy będzie zasięg.",
    );
  });

  it("unknown: „Coś poszło nie tak przy …”, with and without previous data", () => {
    expect(prepareBanner(e10d("unknown"), "failed")?.body).toBe(
      "Coś poszło nie tak przy odjazdach (50%). Nic nie zostało zapisane – działają dane z poprzedniego pobrania.",
    );
    expect(prepareBanner(e10d("unknown", null), "failed")?.body).toBe(
      "Coś poszło nie tak przy odjazdach (50%). Nic nie zostało zapisane. Spróbuj ponownie.",
    );
  });

  it("a failure while saving names the save (83%)", () => {
    expect(prepareBanner(e10d("unknown", OLD, null, 5), "failed")?.body).toBe(
      "Coś poszło nie tak przy zapisie danych (83%). Nic nie zostało zapisane – działają dane z poprzedniego pobrania.",
    );
    expect(prepareBanner(e10d("network", null, null, 5), "failed")?.body).toBe(
      "Połączenie zerwało się przy zapisie danych (83%). Nic nie zostało zapisane. Spróbuj ponownie, gdy będzie zasięg.",
    );
  });

  it("is null outside failed, after a stop or without a download error", () => {
    expect(prepareBanner(e10d(), "start")).toBeNull();
    expect(prepareBanner(stopped(), "stopped")).toBeNull();
    expect(prepareBanner({ ...e10d(), lastError: { kind: "loadFailed" } }, "failed")).toBeNull();
  });
});

describe("readyCard", () => {
  it("„4/4 zbiorów”, „Aktualne na dziś 14:02” (E02c)", () => {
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
    expect(view).toMatchObject({
      variant: "start",
      body: strings.prepare.body.start,
      banner: null,
      stoppedNotice: null,
      ready: null,
    });
    expect(view.rows.map((r) => r.key)).toEqual(["lineup", "stops", "departures", "weather"]);
  });

  it("E02b: downloading body, „Przerwij pobieranie”", () => {
    const view = buildPrepareView(downloading("event"), true, NOW);
    expect(view).toMatchObject({
      variant: "downloading",
      body: strings.prepare.body.downloading,
      action: { kind: "stop" },
    });
    expect(view.rows.map((r) => [r.state, r.meta])).toEqual([
      ["done", "pobrano"],
      ["downloading", ""],
      ["waiting", "rozkład 2–4.07"],
      ["waiting", "prognoza 3 dni"],
    ]);
  });

  it("stopped: a plain notice (no banner), rows as before the start, none failed", () => {
    const view = buildPrepareView(stopped(), true, NOW);
    expect(view).toMatchObject({
      variant: "stopped",
      body: strings.prepare.body.start,
      banner: null,
      stoppedNotice: "Pobieranie przerwane. Nic nie zostało zapisane. Działają dane z poprzedniego pobrania.",
    });
    expect(view.rows.map((r) => r.state)).toEqual(["stale", "stale", "stale", "stale"]);
    expect(buildPrepareView(stopped(null), true, NOW).stoppedNotice).toBe(
      "Pobieranie przerwane. Nic nie zostało zapisane.",
    );
  });

  it("E10d: no body, the banner, the broken row failed", () => {
    const view = buildPrepareView(e10d(), true, NOW);
    expect(view).toMatchObject({ variant: "failed", body: null, stoppedNotice: null });
    expect(view.banner).not.toBeNull();
    expect(view.rows.map((r) => [r.key, r.state, r.meta])).toEqual([
      ["lineup", "stale", "pobrano 28.06, 19:12"],
      ["stops", "stale", "pobrano 28.06, 19:12"],
      ["departures", "failed", "nie zapisano"],
      ["weather", "stale", "pobrano 28.06, 19:12"],
    ]);
  });

  it("E02c: no body", () => {
    expect(buildPrepareView(e02c(), true, NOW).body).toBeNull();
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

  it("start of the download, also after a stop; not when the modal opens mid-download", () => {
    expect(prepareAnnouncement(snap("start"), snap("downloading", 0, "lineup"))).toBe("Pobieranie rozpoczęte.");
    expect(prepareAnnouncement(snap("failed"), snap("downloading", 0, "lineup"))).toBe("Pobieranie rozpoczęte.");
    expect(prepareAnnouncement(snap("stopped"), snap("downloading", 0, "lineup"))).toBe("Pobieranie rozpoczęte.");
    expect(prepareAnnouncement(snap("loading"), snap("downloading", 2, "departures"))).toBeNull();
  });

  it("each row done, with the gender of its name – no percents", () => {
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

  it("stop: „Pobieranie przerwane. Nic nie zostało zapisane.”, only after downloading", () => {
    expect(prepareAnnouncement(snap("downloading", 2, "departures"), snap("stopped"))).toBe(
      "Pobieranie przerwane. Nic nie zostało zapisane.",
    );
    expect(prepareAnnouncement(snap("loading"), snap("stopped"))).toBeNull();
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
    expect(announcementSnapshot(downloading("weather"), "downloading")).toMatchObject({
      doneCount: 4,
      saving: true,
      currentKind: null,
    });
  });
});
