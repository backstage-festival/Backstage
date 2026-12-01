import type { DataPackData, DataPackPhase, DatasetEntry, DatasetInfo, DatasetKind } from "@/store/dataPackStore";
import type { DatasetRowState } from "@/types/components";

import {
  advanceAnnouncement,
  type AnnouncementSnapshot,
  announcementSnapshot,
  buildPrepareView,
  prepareAnnouncement,
  progressStep,
  etaSeconds,
  formatEta,
  formatMb,
  formatProgressMb,
  mbValue,
  percentOf,
  prepareAction,
  prepareBanner,
  prepareVariant,
  progressSummary,
  readyCard,
  shortDay,
  toDatasetRow,
  whenLabel,
} from "../prepareRows";

const MB = 1_000_000;
const NOW = new Date("2027-07-02T14:10:00+02:00");
const NOW_MS = NOW.getTime();
const TODAY_1402 = "2027-07-02T14:02:00+02:00";
const OLD = "2027-06-28T19:12:00+02:00";

const SIZES: Record<DatasetKind, number> = {
  lineup: 0.3 * MB,
  map: 18 * MB,
  stops: 0.2 * MB,
  departures: 1.1 * MB,
  weather: 0.1 * MB,
};
const KINDS: readonly DatasetKind[] = ["lineup", "map", "stops", "departures", "weather"];

const entry = (
  kind: DatasetKind,
  state: DatasetRowState,
  overrides: Partial<Omit<DatasetEntry, "info">> & { info?: Partial<DatasetInfo> } = {},
): DatasetEntry => {
  const { info, ...rest } = overrides;
  return {
    info: {
      kind,
      sizeBytes: SIZES[kind],
      downloadedAt: state === "done" ? TODAY_1402 : null,
      validTo: kind === "departures" || kind === "weather" ? "2027-07-04T23:59:59+02:00" : null,
      stale: state === "stale",
      ...info,
    },
    state,
    bytesDone: state === "done" ? SIZES[kind] : 0,
    startedAtMs: null,
    startedAtBytes: null,
    ...rest,
  };
};

const data = (
  datasets: readonly DatasetEntry[],
  phase: DataPackPhase = "idle",
  lastError: DataPackData["lastError"] = null,
  autoStartArmed = false,
): DataPackData => ({ eventId: "e", phase, datasets, lastError, autoStartArmed });

/** E02a: line-up stale from 28.06, the rest not downloaded. */
const e02a = () =>
  data([
    entry("lineup", "stale", { info: { downloadedAt: OLD } }),
    ...KINDS.slice(1).map((kind) => entry(kind, "missing")),
  ]);

/** E10d: map failed at 11,5 MB, departures missing, the rest done. */
const e10d = (kind: "network" | "unknown" = "network") =>
  data(
    [
      entry("lineup", "done"),
      entry("map", "failed", { bytesDone: 11.5 * MB }),
      entry("stops", "done"),
      entry("departures", "missing"),
      entry("weather", "done"),
    ],
    "failed",
    { kind, failedKind: "map" },
  );

const allDone = () =>
  data(
    KINDS.map((kind) =>
      entry(kind, "done", { info: { downloadedAt: kind === "departures" ? "2027-07-02T14:05:00+02:00" : TODAY_1402 } }),
    ),
    "done",
  );

describe("formatMb", () => {
  it("uses a decimal comma, one decimal, no „,0” for whole sizes", () => {
    expect(formatMb(0)).toBe("0 MB");
    expect(formatMb(18 * MB)).toBe("18 MB");
    expect(formatMb(1 * MB)).toBe("1 MB");
    expect(formatMb(0.3 * MB)).toBe("0,3 MB");
    expect(formatMb(19.7 * MB)).toBe("19,7 MB");
    expect(formatProgressMb(11.5 * MB, 18 * MB)).toBe("11,5 / 18 MB");
  });

  it("keeps „,0” for a size that only rounds to a whole number (E02b „8,0 / 19,7 MB”)", () => {
    expect(mbValue(8_040_000)).toBe("8,0");
    expect(formatProgressMb(8_040_000, 19.7 * MB)).toBe("8,0 / 19,7 MB");
  });

  it("never throws on odd input", () => {
    expect(formatMb(-5)).toBe("0 MB");
    expect(formatMb(Number.NaN)).toBe("0 MB");
    // Float noise of a sum still reads as whole.
    expect(formatMb(0.1 * MB + 0.2 * MB + 0.7 * MB)).toBe("1 MB");
  });
});

describe("dates", () => {
  it("formats today and other days in Europe/Warsaw", () => {
    expect(whenLabel(TODAY_1402, NOW)).toBe("dziś 14:02");
    expect(whenLabel(OLD, NOW)).toBe("28.06, 19:12");
    expect(shortDay("2027-07-04T23:59:59+02:00")).toBe("4.07");
    expect(whenLabel("nope", NOW)).toBe("–");
  });
});

describe("time estimate", () => {
  const downloading = (overrides: Partial<DatasetEntry>) =>
    entry("map", "downloading", { bytesDone: 11.5 * MB, ...overrides });

  it("is null without a start", () => {
    expect(etaSeconds(downloading({ startedAtMs: null, startedAtBytes: 0 }), NOW_MS)).toBeNull();
    expect(etaSeconds(downloading({ startedAtMs: NOW_MS - 10_000, startedAtBytes: null }), NOW_MS)).toBeNull();
  });

  it("waits for 2 s of data", () => {
    expect(etaSeconds(downloading({ startedAtMs: NOW_MS - 1_999, startedAtBytes: 0 }), NOW_MS)).toBeNull();
    expect(etaSeconds(downloading({ startedAtMs: NOW_MS - 2_000, startedAtBytes: 0 }), NOW_MS)).not.toBeNull();
  });

  it("is null when nothing arrived yet", () => {
    expect(etaSeconds(downloading({ startedAtMs: NOW_MS - 5_000, startedAtBytes: 11.5 * MB }), NOW_MS)).toBeNull();
  });

  it("measures only the current attempt when resumed", () => {
    // 1,5 MB in 5 s = 0,3 MB/s; 6,5 MB left → 22 s.
    const resumed = downloading({ startedAtMs: NOW_MS - 5_000, startedAtBytes: 10 * MB });
    expect(etaSeconds(resumed, NOW_MS)).toBe(22);
    // From scratch: 11,5 MB in 5 s → 2,83 s left.
    expect(etaSeconds(downloading({ startedAtMs: NOW_MS - 5_000, startedAtBytes: 0 }), NOW_MS)).toBe(3);
  });

  it("is at least 1 s", () => {
    const almost = entry("map", "downloading", { bytesDone: 18 * MB, startedAtMs: NOW_MS - 5_000, startedAtBytes: 0 });
    expect(etaSeconds(almost, NOW_MS)).toBe(1);
  });

  it("switches to minutes from 60 s", () => {
    expect(formatEta(20)).toEqual({ label: "ok. 20 s", spoken: "około 20 sekund" });
    expect(formatEta(59)).toEqual({ label: "ok. 59 s", spoken: "około 59 sekund" });
    expect(formatEta(60)).toEqual({ label: "ok. 1 min", spoken: "około 1 minuta" });
    expect(formatEta(150).label).toBe("ok. 3 min");
  });
});

describe("toDatasetRow", () => {
  it("missing: size, extra, „nie pobrano” (E02a)", () => {
    expect(toDatasetRow(entry("map", "missing"), "start", NOW)).toMatchObject({
      key: "map",
      name: "Mapa terenu",
      icon: "map",
      state: "missing",
      meta: "18 MB · nie pobrano",
      accessibilityLabel: "Mapa terenu, 18 MB, nie pobrano",
    });
    expect(toDatasetRow(entry("departures", "missing"), "start", NOW).meta).toBe(
      "1,1 MB · rozkład 2–4.07 · nie pobrano",
    );
    expect(toDatasetRow(entry("weather", "missing"), "start", NOW).meta).toBe("0,1 MB · prognoza 3 dni · nie pobrano");
  });

  it("stale: „pobrano 28.06, 19:12” (E02a)", () => {
    const row = toDatasetRow(entry("lineup", "stale", { info: { downloadedAt: OLD } }), "start", NOW);
    expect(row).toMatchObject({ icon: "plan", meta: "0,3 MB · pobrano 28.06, 19:12" });
    expect(row.accessibilityLabel).toBe("Line-up, 0,3 MB, stare dane, pobrano 28.06, 19:12");
  });

  it("waiting: size and extra (E02b)", () => {
    const row = toDatasetRow(entry("departures", "waiting"), "downloading", NOW);
    expect(row).toMatchObject({ icon: "return", meta: "1,1 MB · rozkład 2–4.07" });
    expect(row.accessibilityLabel).toBe("Odjazdy, 1,1 MB, rozkład 2–4.07, czeka");
  });

  it("downloading: progress, percent and the estimate as a lowercase tail (E02b)", () => {
    const row = toDatasetRow(
      entry("map", "downloading", { bytesDone: 11.5 * MB, startedAtMs: NOW_MS - 5_000, startedAtBytes: 10 * MB }),
      "downloading",
      NOW,
    );
    expect(row).toMatchObject({ meta: "11,5 / 18 MB", metaTail: "ok. 22 s", percent: "64%" });
    expect(row.progress).toBeCloseTo(11.5 / 18);
    expect(row.accessibilityLabel).toBe("Mapa terenu, 18 MB, pobrano 64 procent, około 22 sekundy");
  });

  it("downloading without an estimate has no tail", () => {
    const row = toDatasetRow(entry("map", "downloading", { bytesDone: 0 }), "downloading", NOW);
    expect(row.metaTail).toBeUndefined();
    expect(row).toMatchObject({ meta: "0 / 18 MB", percent: "0%", progress: 0 });
  });

  it("done: „pobrano dziś” while downloading, „dziś” in done / failed (E02b vs E02c, E10d)", () => {
    const done = entry("lineup", "done");
    expect(toDatasetRow(done, "downloading", NOW).meta).toBe("0,3 MB · pobrano dziś 14:02");
    expect(toDatasetRow(done, "done", NOW).meta).toBe("0,3 MB · dziś 14:02");
    expect(toDatasetRow(done, "failed", NOW).meta).toBe("0,3 MB · dziś 14:02");
    expect(toDatasetRow(done, "done", NOW).accessibilityLabel).toBe("Line-up, 0,3 MB, pobrano dziś 14:02");
  });

  it("failed: „przerwano przy 11,5 / 18 MB” with the bar (E10d)", () => {
    const row = toDatasetRow(entry("map", "failed", { bytesDone: 11.5 * MB }), "failed", NOW);
    expect(row).toMatchObject({ meta: "przerwano przy 11,5 / 18 MB", state: "failed" });
    expect(row.progress).toBeCloseTo(11.5 / 18);
    expect(row.percent).toBeUndefined();
    expect(row.accessibilityLabel).toBe("Mapa terenu, błąd, przerwano przy 64 procent");
  });

  it("missing / stale after „Przerwij” keep the state and say where it stopped", () => {
    const missing = toDatasetRow(entry("map", "missing", { bytesDone: 11.5 * MB }), "stopped", NOW);
    expect(missing).toMatchObject({ state: "missing", meta: "przerwano przy 11,5 / 18 MB" });
    expect(missing.progress).toBeUndefined();
    const stale = toDatasetRow(entry("lineup", "stale", { bytesDone: 0.1 * MB }), "stopped", NOW);
    expect(stale).toMatchObject({ state: "stale", meta: "przerwano przy 0,1 / 0,3 MB" });
  });

  it("uses the E02 icons", () => {
    expect(KINDS.map((kind) => toDatasetRow(entry(kind, "missing"), "start", NOW).icon)).toEqual([
      "plan",
      "map",
      "pin",
      "return",
      "weather",
    ]);
  });

  it("percent stays below 100 until done", () => {
    expect(percentOf(entry("map", "downloading", { bytesDone: 17.99 * MB }))).toBe(99);
    expect(percentOf(entry("map", "done"))).toBe(100);
    expect(percentOf(entry("map", "missing", { info: { sizeBytes: 0 } }))).toBe(0);
  });
});

describe("prepareVariant", () => {
  it("is loading without rows", () => {
    expect(prepareVariant(data([]), true)).toBe("loading");
  });

  it("done wins over everything", () => {
    expect(prepareVariant({ ...allDone(), phase: "failed" }, false)).toBe("done");
  });

  it("failed wins over offline (E10d)", () => {
    expect(prepareVariant(e10d(), false)).toBe("failed");
  });

  it("keeps failed while a reload keeps the download error", () => {
    expect(prepareVariant({ ...e10d(), phase: "loading" }, true)).toBe("failed");
  });

  it("downloading wins over offline", () => {
    expect(prepareVariant({ ...e02a(), phase: "downloading" }, false)).toBe("downloading");
  });

  it("offline wins over stopped and start", () => {
    expect(prepareVariant({ ...e02a(), phase: "stopped" }, false)).toBe("offline");
    expect(prepareVariant(e02a(), false)).toBe("offline");
  });

  it("unknown network (null) is not offline", () => {
    expect(prepareVariant(e02a(), null)).toBe("start");
  });

  it("stopped, otherwise start", () => {
    expect(prepareVariant({ ...e02a(), phase: "stopped" }, true)).toBe("stopped");
    expect(prepareVariant(e02a(), true)).toBe("start");
  });

  describe("reload (phase loading) with rows", () => {
    const afterStop = () =>
      data([entry("lineup", "done"), entry("map", "missing", { bytesDone: 4 * MB }), entry("stops", "missing")], "loading");

    it("stays stopped while a dataset has partial bytes (no „Pobierz” flash)", () => {
      expect(prepareVariant(afterStop(), true)).toBe("stopped");
      expect(prepareAction(afterStop(), prepareVariant(afterStop(), true))?.label).toBe("Wznów · 14,2 MB");
    });

    it("counts a partial stale dataset too", () => {
      const d = data([entry("lineup", "stale", { bytesDone: 0.1 * MB }), entry("map", "missing")], "loading");
      expect(prepareVariant(d, true)).toBe("stopped");
    });

    it("is start without partial bytes", () => {
      expect(prepareVariant({ ...e02a(), phase: "loading" }, true)).toBe("start");
    });

    it("failed (download error kept by the reload) wins over partial bytes", () => {
      expect(prepareVariant({ ...e10d(), phase: "loading" }, true)).toBe("failed");
    });

    it("offline still wins over the reloaded stopped state", () => {
      expect(prepareVariant(afterStop(), false)).toBe("offline");
    });
  });
});

describe("progressSummary", () => {
  it("start / stopped / done: „Zbiory · 5” + „razem 19,7 MB”", () => {
    expect(progressSummary(e02a(), "start")).toEqual({
      left: "Zbiory · 5",
      right: "razem 19,7 MB",
      accessibilityLabel: "5 zbiorów, razem 19,7 MB",
    });
    expect(progressSummary(allDone(), "done").left).toBe("Zbiory · 5");
  });

  it("downloading: „2 z 5 gotowe” + bytes", () => {
    const d = data(
      [
        entry("lineup", "done"),
        entry("map", "downloading", { bytesDone: 7.54 * MB }),
        entry("stops", "done"),
        entry("departures", "waiting"),
        entry("weather", "waiting"),
      ],
      "downloading",
    );
    expect(progressSummary(d, "downloading")).toEqual({
      left: "2 z 5 gotowe",
      right: "8,0 / 19,7 MB",
      accessibilityLabel: "2 z 5 gotowe, 8,0 z 19,7 MB",
    });
  });

  it("failed: „3 z 5 gotowe” + „zostało 7,6 MB” (E10d)", () => {
    expect(progressSummary(e10d(), "failed")).toMatchObject({ left: "3 z 5 gotowe", right: "zostało 7,6 MB" });
  });

  it("does not throw on an empty list", () => {
    expect(progressSummary(data([]), "loading")).toMatchObject({ left: "Zbiory · 0", right: "razem 0 MB" });
  });
});

describe("prepareAction", () => {
  it("start: accent with download icon, size and Wi-Fi hint (E02a)", () => {
    expect(prepareAction(e02a(), "start")).toEqual({
      kind: "start",
      label: "Pobierz dane wydarzenia",
      variant: "primary",
      icon: "download",
      caption: "19,7 MB · najlepiej przez Wi-Fi",
    });
  });

  it("downloading: secondary „Przerwij pobieranie” (E02b)", () => {
    expect(prepareAction(e02a(), "downloading")).toEqual({
      kind: "stop",
      label: "Przerwij pobieranie",
      variant: "secondary",
      caption: "Pobrane zbiory zostaną w telefonie",
    });
  });

  it("failed: „Ponów · 7,6 MB”, resumes from the failed bytes (E10d)", () => {
    expect(prepareAction(e10d(), "failed")).toEqual({
      kind: "retry",
      label: "Ponów · 7,6 MB",
      variant: "primary",
      icon: "sync",
      caption: "Wznowi od 11,5 MB · pobrane zbiory działają",
    });
  });

  it("stopped: „Wznów · …” from the interrupted dataset", () => {
    const d = data([entry("lineup", "done"), entry("map", "missing", { bytesDone: 4 * MB })], "stopped");
    expect(prepareAction(d, "stopped")).toMatchObject({
      kind: "retry",
      label: "Wznów · 14 MB",
      caption: "Wznowi od 4 MB · pobrane zbiory działają",
    });
  });

  it("stopped before any byte: no „wznowi od”", () => {
    expect(prepareAction({ ...e02a(), phase: "stopped" }, "stopped")?.caption).toBe("Pobrane zbiory działają");
  });

  it("done: „Do planu” with the arrow (E02c)", () => {
    expect(prepareAction(allDone(), "done")).toEqual({
      kind: "toPlan",
      label: "Do planu",
      variant: "primary",
      icon: "arrowRight",
      caption: "Odśwież rano, jeśli line-up się zmieni",
    });
  });

  it("offline, not armed: active outline „Pobierz samo, gdy wróci zasięg” → arm", () => {
    expect(prepareAction(e02a(), "offline")).toEqual({
      kind: "arm",
      variant: "secondary",
      label: "Pobierz samo, gdy wróci zasięg",
      caption: null,
    });
  });

  it("offline, armed: „Nie pobieraj samo” → disarm, with the caption", () => {
    const armed = data(e02a().datasets, "idle", null, true);
    expect(prepareAction(armed, "offline")).toEqual({
      kind: "disarm",
      variant: "secondary",
      label: "Nie pobieraj samo",
      caption: "Pobieranie ruszy samo, gdy wróci zasięg",
    });
  });

  it("no action while loading", () => {
    expect(prepareAction(data([]), "loading")).toBeNull();
  });
});

describe("announcements", () => {
  const snap = (overrides: Partial<AnnouncementSnapshot> = {}): AnnouncementSnapshot => ({
    variant: "downloading",
    doneCount: 1,
    total: 5,
    currentKind: "map",
    currentPercent: 10,
    lastAnnouncedAtMs: null,
    announcedStep: null,
    ...overrides,
  });

  it("steps: highest reached of 25 / 50 / 75", () => {
    expect([0, 24, 25, 49, 50, 74, 75, 99].map(progressStep)).toEqual([0, 0, 25, 25, 50, 50, 75, 75]);
  });

  it("says nothing on the first look", () => {
    expect(prepareAnnouncement(null, snap(), NOW_MS)).toBeNull();
  });

  it("start of the download", () => {
    expect(prepareAnnouncement(snap({ variant: "start" }), snap({ currentPercent: 0 }), NOW_MS)).toBe(
      "Pobieranie rozpoczęte.",
    );
  });

  it("each dataset done, with the gender of its name", () => {
    const next = (doneCount: number) => snap({ doneCount, currentKind: "stops", currentPercent: 0 });
    expect(prepareAnnouncement(snap({ currentKind: "lineup", doneCount: 1 }), next(2), NOW_MS)).toBe(
      "Line-up pobrany. 2 z 5 gotowe.",
    );
    expect(prepareAnnouncement(snap({ currentKind: "map", doneCount: 1 }), next(2), NOW_MS)).toBe(
      "Mapa terenu pobrana. 2 z 5 gotowe.",
    );
    expect(prepareAnnouncement(snap({ currentKind: "departures", doneCount: 1 }), next(2), NOW_MS)).toBe(
      "Odjazdy pobrane. 2 z 5 gotowe.",
    );
  });

  it("dataset done without a known previous dataset: counts only", () => {
    expect(prepareAnnouncement(snap({ currentKind: null }), snap({ doneCount: 2 }), NOW_MS)).toBe("2 z 5 gotowe");
  });

  it("stop, and all done", () => {
    expect(prepareAnnouncement(snap(), snap({ variant: "stopped", currentKind: null }), NOW_MS)).toBe(
      "Pobieranie przerwane. Pobrane zbiory zostały w telefonie.",
    );
    expect(prepareAnnouncement(snap(), snap({ variant: "done", doneCount: 5 }), NOW_MS)).toBe(
      "Wszystkie zbiory pobrane. Gotowe do pracy offline.",
    );
    expect(prepareAnnouncement(snap({ variant: "done" }), snap({ variant: "done" }), NOW_MS)).toBeNull();
  });

  it("a failure is not announced (the E10d banner is a live region)", () => {
    expect(prepareAnnouncement(snap(), snap({ variant: "failed", currentKind: null }), NOW_MS)).toBeNull();
  });

  it("progress: a step once, below a step nothing", () => {
    expect(prepareAnnouncement(snap(), snap({ currentPercent: 20 }), NOW_MS)).toBeNull();
    expect(prepareAnnouncement(snap(), snap({ currentPercent: 26 }), NOW_MS)).toBe("Mapa terenu: 25 procent.");
    expect(
      prepareAnnouncement(snap({ announcedStep: { kind: "map", step: 25 } }), snap({ currentPercent: 40 }), NOW_MS),
    ).toBeNull();
  });

  it("two steps at once: only the higher one", () => {
    expect(prepareAnnouncement(snap({ currentPercent: 20 }), snap({ currentPercent: 80 }), NOW_MS)).toBe(
      "Mapa terenu: 75 procent.",
    );
  });

  it("progress waits 10 s after the last announcement", () => {
    const previous = snap({ lastAnnouncedAtMs: NOW_MS - 9_999, announcedStep: { kind: "map", step: 25 } });
    expect(prepareAnnouncement(previous, snap({ currentPercent: 55 }), NOW_MS)).toBeNull();
    expect(prepareAnnouncement(previous, snap({ currentPercent: 55 }), NOW_MS + 1)).toBe("Mapa terenu: 50 procent.");
  });

  it("events ignore the 10 s limit", () => {
    const previous = snap({ lastAnnouncedAtMs: NOW_MS - 1, currentKind: "lineup" });
    expect(prepareAnnouncement(previous, snap({ doneCount: 2 }), NOW_MS)).toBe("Line-up pobrany. 2 z 5 gotowe.");
  });

  it("a step of another dataset is not „already said”", () => {
    const previous = snap({ announcedStep: { kind: "lineup", step: 75 } });
    expect(prepareAnnouncement(previous, snap({ currentPercent: 30 }), NOW_MS)).toBe("Mapa terenu: 25 procent.");
  });

  describe("advanceAnnouncement (memory)", () => {
    it("remembers the time and the step after a progress announcement", () => {
      const { text, state } = advanceAnnouncement(snap(), snap({ currentPercent: 52 }), NOW_MS);
      expect(text).toBe("Mapa terenu: 50 procent.");
      expect(state).toMatchObject({ lastAnnouncedAtMs: NOW_MS, announcedStep: { kind: "map", step: 50 } });
    });

    it("keeps the memory when nothing is said", () => {
      const previous = snap({ lastAnnouncedAtMs: 1, announcedStep: { kind: "map", step: 25 } });
      const { text, state } = advanceAnnouncement(previous, snap({ currentPercent: 30 }), NOW_MS);
      expect(text).toBeNull();
      expect(state).toMatchObject({ lastAnnouncedAtMs: 1, announcedStep: { kind: "map", step: 25 } });
    });

    it("resume at the same step after stop: no repeat of 50 %", () => {
      let t = NOW_MS;
      let state: AnnouncementSnapshot | null = null;
      const step = (next: AnnouncementSnapshot) => {
        const result = advanceAnnouncement(state, next, t);
        state = result.state;
        t += 11_000;
        return result.text;
      };
      step(snap({ currentPercent: 10 })); // first look
      expect(step(snap({ currentPercent: 52 }))).toBe("Mapa terenu: 50 procent.");
      expect(step(snap({ variant: "stopped", currentKind: null, currentPercent: null }))).toBe(
        "Pobieranie przerwane. Pobrane zbiory zostały w telefonie.",
      );
      expect(step(snap({ currentPercent: 52 }))).toBe("Pobieranie rozpoczęte.");
      expect(step(snap({ currentPercent: 60 }))).toBeNull();
      expect(step(snap({ currentPercent: 76 }))).toBe("Mapa terenu: 75 procent.");
    });

    it("a resume above a step counts that step as said", () => {
      const { state } = advanceAnnouncement(snap({ variant: "stopped" }), snap({ currentPercent: 64 }), NOW_MS);
      expect(state.announcedStep).toEqual({ kind: "map", step: 50 });
    });
  });

  it("announcementSnapshot reads the downloading dataset", () => {
    const d = data(
      [entry("lineup", "done"), entry("map", "downloading", { bytesDone: 11.5 * MB }), entry("stops", "waiting")],
      "downloading",
    );
    expect(announcementSnapshot(d, "downloading")).toEqual({
      variant: "downloading",
      doneCount: 1,
      total: 3,
      currentKind: "map",
      currentPercent: 64,
      lastAnnouncedAtMs: null,
      announcedStep: null,
    });
    expect(announcementSnapshot(data([]), "loading")).toMatchObject({ currentKind: null, currentPercent: null, total: 0 });
  });
});

describe("prepareBanner", () => {
  it("network: the connection dropped at the dataset (E10d)", () => {
    expect(prepareBanner(e10d("network"), "failed")).toEqual({
      title: "Pobieranie przerwane",
      body: "Połączenie zerwało się przy mapie terenu. 3 z 5 zbiorów są już w telefonie.",
      accessibilityLabel:
        "Pobieranie przerwane. Połączenie zerwało się przy mapie terenu. 3 z 5 zbiorów są już w telefonie.",
    });
  });

  it("unknown: no „połączenie zerwało się”", () => {
    const body = prepareBanner(e10d("unknown"), "failed")?.body ?? "";
    expect(body).not.toContain("Połączenie");
    expect(body).toContain("przy mapie terenu");
  });

  it("uses the singular for one dataset", () => {
    const d = data([entry("lineup", "done"), entry("map", "failed")], "failed", { kind: "network", failedKind: "map" });
    expect(prepareBanner(d, "failed")?.body).toContain("1 z 2 zbiorów jest już w telefonie");
  });

  it("is null outside failed or without a download error", () => {
    expect(prepareBanner(e10d(), "start")).toBeNull();
    expect(prepareBanner({ ...e10d(), lastError: { kind: "loadFailed" } }, "failed")).toBeNull();
  });
});

describe("readyCard", () => {
  it("band, total, newest time and departures validTo (E02c)", () => {
    expect(readyCard(allDone(), "done", NOW)).toEqual({
      band: "5/5 zbiorów",
      bandTrailing: "19,7 MB",
      title: "Gotowe do pracy offline",
      meta: "Aktualne na dziś 14:05 · odjazdy do 4.07",
      accessibilityLabel: "Gotowe do pracy offline. 5/5 zbiorów, 19,7 MB. Aktualne na dziś 14:05, odjazdy do 4.07.",
    });
  });

  it("drops the departures part without validTo", () => {
    const d = data([entry("lineup", "done")], "done");
    expect(readyCard(d, "done", NOW)?.meta).toBe("Aktualne na dziś 14:02");
  });

  it("is null outside done", () => {
    expect(readyCard(allDone(), "start", NOW)).toBeNull();
  });
});

describe("buildPrepareView", () => {
  it("E02a: start body, no banner, no card, rows in display order", () => {
    const view = buildPrepareView(e02a(), true, NOW);
    expect(view.variant).toBe("start");
    expect(view.body).toMatch(/^Pobierz dane, póki masz sieć/);
    expect(view.banner).toBeNull();
    expect(view.ready).toBeNull();
    expect(view.offline).toBeNull();
    expect(view.rows.map((row) => row.key)).toEqual(KINDS);
  });

  it("E02b: downloading body", () => {
    expect(buildPrepareView({ ...e02a(), phase: "downloading" }, true, NOW).body).toBe(
      "Pobieranie trwa też po zamknięciu okna. Nie wyłączaj Wi-Fi.",
    );
  });

  it("E02c / E10d: no body", () => {
    expect(buildPrepareView(allDone(), true, NOW)).toMatchObject({ variant: "done", body: null });
    expect(buildPrepareView(e10d(), false, NOW)).toMatchObject({ variant: "failed", body: null });
  });

  it("offline: only the S02 notice, no E02a body", () => {
    const view = buildPrepareView(e02a(), false, NOW);
    expect(view.body).toBeNull();
    expect(view.offline).toEqual({
      eyebrow: "Brak zasięgu",
      title: "Pobieranie niemożliwe",
      body: "Pobrane zbiory działają. Resztę pobierzesz, gdy wróci sieć.",
    });
  });

  it("stopped keeps the E02a body", () => {
    expect(buildPrepareView({ ...e02a(), phase: "stopped" }, true, NOW).body).toMatch(/^Pobierz dane, póki masz sieć/);
  });

  it("loading: no rows, no action", () => {
    expect(buildPrepareView(data([], "loading"), true, NOW)).toMatchObject({ variant: "loading", rows: [], action: null });
  });
});
