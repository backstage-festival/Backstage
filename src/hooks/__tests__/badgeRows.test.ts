import type { Badge, BadgeCode } from "@/domain/entities/Badge";
import type { Concert, Stage } from "@/domain/entities/Event";
import type { CheckIn } from "@/domain/entities/Schedule";

import {
  BADGE_META,
  badgesHeader,
  badgeStateOf,
  buildBadgeItems,
  buildCheckInRows,
  checkInsHeader,
  newBadgeAnnouncement,
  newBadgesAnnouncement,
  shortDayTime,
  sortBadges,
  spokenBadgeName,
  toBadgeItemProps,
} from "../badgeRows";

/** Festival starts Fri 2.07.2027 14:00 in Warsaw. */
const event = { startsAt: "2027-07-02T14:00:00+02:00" };

const badge = (code: BadgeCode, p: Partial<Badge> = {}): Badge => ({
  code,
  progress: 0,
  goal: 1,
  earned: false,
  earnedAt: null,
  ...p,
});

const earned = (code: BadgeCode, earnedAt: string): Badge =>
  badge(code, { earned: true, progress: 1, earnedAt });

describe("badgeStateOf", () => {
  it("maps earned / in progress / locked", () => {
    expect(badgeStateOf({ earned: true, progress: 1 })).toBe("earned");
    expect(badgeStateOf({ earned: false, progress: 2 })).toBe("inProgress");
    expect(badgeStateOf({ earned: false, progress: 0 })).toBe("locked");
  });
});

describe("BADGE_META", () => {
  it("has the icons from the brief", () => {
    expect(BADGE_META.prepared.icon).toBe("download");
    expect(BADGE_META.night_owl.icon).toBe("moon");
    expect(BADGE_META.all_three_days.icon).toBe("calendar");
    expect(BADGE_META.three_stages.icon).toBe("stage");
  });

  it("keeps the soft hyphen in the visible name only", () => {
    expect(BADGE_META.prepared.name).toBe("Przygo\u00ADtowany");
    expect(spokenBadgeName("prepared")).toBe("Przygotowany");
  });
});

describe("toBadgeItemProps – earned", () => {
  it("shows the date alone when earned before the start", () => {
    const item = toBadgeItemProps(earned("prepared", "2027-07-01T18:00:00+02:00"), { event, isNew: false });

    expect(item).toMatchObject({ state: "earned", detail: "Czw 1.07", icon: "download", isNew: false });
    expect(item.accessibilityLabel).toBe("Przygotowany, zdobyta, czwartek 1 lipca");
  });

  it("shows weekday and time when earned exactly at the start (= during the festival)", () => {
    const item = toBadgeItemProps(earned("three_stages", "2027-07-02T14:00:00+02:00"), { event, isNew: false });

    expect(item.detail).toBe("Pt 14:00");
    expect(item.accessibilityLabel).toBe("Trzy sceny, zdobyta, piątek 14:00");
  });

  it("shows weekday and time after the start", () => {
    const item = toBadgeItemProps(earned("night_owl", "2027-07-03T01:12:00+02:00"), { event, isNew: true });

    expect(item).toMatchObject({ detail: "Sob 01:12", isNew: true });
    expect(item.accessibilityLabel).toBe("Nocny marek, zdobyta, sobota 01:12, nowa");
  });

  it("shows weekday and time when there is no event", () => {
    const item = toBadgeItemProps(earned("prepared", "2027-07-01T18:00:00+02:00"), { event: null, isNew: false });

    expect(item.detail).toBe("Czw 18:00");
  });

  it("does not throw on an invalid earnedAt or event start", () => {
    const bad = toBadgeItemProps(earned("prepared", "garbage"), { event, isNew: false });
    expect(bad.detail).toBe("–");
    expect(bad.accessibilityLabel).toBe("Przygotowany, zdobyta");

    const badStart = toBadgeItemProps(earned("prepared", "2027-07-01T18:00:00+02:00"), {
      event: { startsAt: "nope" },
      isNew: false,
    });
    expect(badStart.detail).toBe("Czw 18:00");
  });
});

describe("toBadgeItemProps – not earned", () => {
  it("three_stages: progress „2/3 sceny”", () => {
    const item = toBadgeItemProps(badge("three_stages", { progress: 2, goal: 3 }), { event, isNew: false });

    expect(item).toMatchObject({ state: "inProgress", detail: "2/3 sceny", progress: { done: 2, total: 3 } });
    expect(item.accessibilityLabel).toBe("Trzy sceny, niezdobyta. Postęp: 2 z 3 sceny");
  });

  it("all_three_days: progress „1/3 dni” with the goal from the domain", () => {
    const item = toBadgeItemProps(badge("all_three_days", { progress: 1, goal: 3 }), { event, isNew: false });
    expect(item.detail).toBe("1/3 dni");
    expect(item.accessibilityLabel).toBe("Wszystkie 3 dni, niezdobyta. Postęp: 1 z 3 dni");

    const fourDays = toBadgeItemProps(badge("all_three_days", { progress: 0, goal: 4 }), { event, isNew: false });
    expect(fourDays).toMatchObject({ state: "locked", detail: "0/4 dni" });
  });

  it("night_owl: the condition instead of progress", () => {
    const item = toBadgeItemProps(badge("night_owl"), { event, isNew: false });

    expect(item).toMatchObject({ state: "locked", detail: "Check-in po 1:00", icon: "moon" });
    expect(item.accessibilityLabel).toBe("Nocny marek, niezdobyta. Check-in po 1:00. Postęp: 0 z 1");
  });

  it("prepared: a short condition and a full TalkBack sentence", () => {
    const item = toBadgeItemProps(badge("prepared"), { event, isNew: false });

    expect(item.detail).toBe("Pobierz przed startem");
    expect(item.accessibilityLabel).toBe(
      "Przygotowany, niezdobyta. Pobierz dane festiwalu przed jego startem. Postęp: 0 z 1",
    );
  });

  it("is never new", () => {
    expect(toBadgeItemProps(badge("night_owl"), { event, isNew: true }).isNew).toBe(false);
  });
});

describe("sortBadges / buildBadgeItems", () => {
  it("puts earned first by earnedAt (invalid last), then the rest in metadata order", () => {
    const badges = [
      badge("all_three_days", { progress: 1, goal: 3 }),
      earned("night_owl", "2027-07-03T01:00:00+02:00"),
      badge("three_stages", { progress: 2, goal: 3 }),
      earned("prepared", "garbage"),
      earned("prepared", "2027-07-01T18:00:00+02:00"),
    ];

    expect(sortBadges(badges).map((x) => [x.code, x.earnedAt])).toEqual([
      ["prepared", "2027-07-01T18:00:00+02:00"],
      ["night_owl", "2027-07-03T01:00:00+02:00"],
      ["prepared", "garbage"],
      ["three_stages", null],
      ["all_three_days", null],
    ]);
  });

  it("orders not-earned badges like E09: three stages, night owl, all days", () => {
    const items = buildBadgeItems(
      [badge("all_three_days", { goal: 3 }), badge("night_owl"), badge("three_stages", { goal: 3 })],
      event,
      new Set(),
    );
    expect(items.map((item) => item.icon)).toEqual(["stage", "moon", "calendar"]);
  });

  it("marks only codes from newCodes as new", () => {
    const items = buildBadgeItems(
      [earned("prepared", "2027-07-01T18:00:00+02:00"), earned("three_stages", "2027-07-02T20:00:00+02:00")],
      event,
      new Set<BadgeCode>(["three_stages"]),
    );
    expect(items.map((item) => item.isNew)).toEqual([false, true]);
  });
});

describe("newBadgesAnnouncement", () => {
  it("is null without new badges, one sentence for one, a list in tile order for more", () => {
    expect(newBadgesAnnouncement(new Set())).toBeNull();
    expect(newBadgesAnnouncement(new Set<BadgeCode>(["night_owl"]))).toBe("Nowa odznaka: Nocny marek");
    expect(newBadgesAnnouncement(new Set<BadgeCode>(["night_owl", "prepared"]))).toBe(
      "Nowe odznaki: Przygotowany, Nocny marek",
    );
  });
});

describe("newBadgeAnnouncement", () => {
  it("names the badge without the soft hyphen", () => {
    expect(newBadgeAnnouncement("prepared")).toBe("Nowa odznaka: Przygotowany");
  });
});

describe("badgesHeader", () => {
  it("counts earned of all and names the event", () => {
    const header = badgesHeader(
      [{ earned: true }, { earned: true }, { earned: true }, { earned: false }, { earned: false }, { earned: false }],
      "Stocznia Sound",
    );
    expect(header).toEqual({ counter: "3 z 6", accessibilityLabel: "Odznaki. 3 z 6, Stocznia Sound" });
  });

  it("leaves the event out when there is none", () => {
    expect(badgesHeader([{ earned: true }], null).accessibilityLabel).toBe("Odznaki. 1 z 1");
    expect(badgesHeader([{ earned: true }], "").accessibilityLabel).toBe("Odznaki. 1 z 1");
  });

  it("does not assume a number of badges", () => {
    expect(badgesHeader([], "X").counter).toBe("0 z 0");
  });
});

describe("check-in rows", () => {
  const stages: Stage[] = [
    { id: "st-main", eventId: "e", name: "Główna", location: { latitude: 0, longitude: 0 } },
    { id: "st-docks", eventId: "e", name: "Doki", location: { latitude: 0, longitude: 0 } },
  ];
  const concert = (id: string, artist: string, stageId: string): Concert => ({
    id,
    eventId: "e",
    stageId,
    artist,
    startsAt: "2027-07-02T20:15:00+02:00",
    endsAt: "2027-07-02T21:30:00+02:00",
  });
  const concerts = [
    concert("c-wilga", "Wilga i Fale", "st-main"),
    concert("c-bursztyn", "Bursztyn Trio", "st-docks"),
    concert("c-lost-stage", "Bez Sceny", "st-gone"),
  ];
  const checkIn = (id: string, concertId: string, createdAt: string): CheckIn => ({
    id,
    userId: "u",
    concertId,
    createdAt,
  });

  it("keeps the store order, uses the check-in time and skips unknown concerts", () => {
    const rows = buildCheckInRows(
      [
        checkIn("ci-1", "c-wilga", "2027-07-02T20:22:00+02:00"),
        checkIn("ci-2", "c-unknown", "2027-07-02T20:00:00+02:00"),
        checkIn("ci-3", "c-bursztyn", "2027-07-02T19:58:00+02:00"),
      ],
      concerts,
      stages,
    );

    expect(rows).toEqual([
      {
        key: "ci-1",
        title: "Wilga i Fale",
        meta: "S1 Główna · Pt 20:22",
        serial: undefined,
        accessibilityLabel: "Wilga i Fale, Scena 1 Główna, piątek 20:22",
      },
      {
        key: "ci-3",
        title: "Bursztyn Trio",
        meta: "S2 Doki · Pt 19:58",
        serial: undefined,
        accessibilityLabel: "Bursztyn Trio, Scena 2 Doki, piątek 19:58",
      },
    ]);
    expect(checkInsHeader(rows)).toBe("Koncerty z check-inem · 2");
  });

  it("leaves only the time when the stage is missing and never throws on a bad date", () => {
    const rows = buildCheckInRows([checkIn("ci", "c-lost-stage", "garbage")], concerts, stages);

    expect(rows).toEqual([
      expect.objectContaining({ title: "Bez Sceny", meta: "–", accessibilityLabel: "Bez Sceny" }),
    ]);
  });

  it("is empty without check-ins", () => {
    const rows = buildCheckInRows([], concerts, stages);
    expect(rows).toEqual([]);
    expect(checkInsHeader(rows)).toBe("Koncerty z check-inem · 0");
  });
});

describe("shortDayTime", () => {
  it("formats in Europe/Warsaw, also across midnight UTC", () => {
    expect(shortDayTime("2027-07-02T23:30:00Z")).toBe("Sob 01:30");
  });
});
