/**
 * Polish UI strings and TalkBack labels (boards C01, C03, C04, C05, C09, C11).
 * Normal casing only – uppercase is done with textTransform (textStyle tokens),
 * so TalkBack reads words, not letters.
 */

/** Polish plural form: 1 → one, 2–4 (not 12–14) → few, everything else → many. */
export function plural(
  n: number,
  one: string,
  few: string,
  many: string,
): string {
  const abs = Math.abs(n);
  if (abs === 1) return one;
  const lastDigit = abs % 10;
  const lastTwo = abs % 100;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14))
    return few;
  return many;
}

const minutesWord = (n: number) => plural(n, "minuta", "minuty", "minut");
const messagesWord = (n: number) =>
  plural(n, "wiadomość", "wiadomości", "wiadomości");

export const strings = {
  common: {
    separator: " · ",
    you: "Ty",
  },

  /** StatusTag (C11) – in pattern mode the label starts with a prefix. */
  statusTag: {
    warningPrefix: "Uwaga:",
    errorPrefix: "Błąd:",
  },

  /** Short status words shared by several components. */
  status: {
    queued: "W kolejce",
    sending: "Wysyłanie…",
    sent: "Wysłana",
    stale: "Nieaktualna",
    failed: "Nie wysłano",
    inPlan: "W planie",
    conflict: "Kolizja",
    played: "Zagrane",
    leaveNow: "Wyjdź teraz",
    missed: "Nie zdążysz",
    offline: "Offline",
    online: "Online",
    now: "Teraz",
  },

  /** TEMP: labels used only by placeholder screens until the screen tasks. */
  placeholder: {
    prepare: "Przygotuj się",
    downloadMap: "Pobierz mapę",
    downloadMapDisabled: "Brak zasięgu – pobierzesz, gdy wróci sieć.",
    variant200: "Tekst 200 %",
    variantPatterns: "Wzory zamiast koloru",
    variantHighContrast: "Wysoki kontrast",
  },

  /** C01 · PerformanceCard + NowPass */
  plan: {
    stageCode: (stageNumber: number) => `S${stageNumber}`,
    timeRange: (start: string, end: string) => `${start}–${end}`,
    conflictLine: (stageNumber: number, time: string) =>
      `Kolizja · S${stageNumber} od ${time}`,
    addToPlan: "Dodaj do planu",
    inPlan: "W planie",
    played: "Zagrane",
    pass: {
      eyebrow: (stageNumber: number, stageName: string) =>
        `S${stageNumber} · Scena ${stageName} · teraz`,
      remaining: (minutes: number) => `Zostało ${minutes} min`,
      serial: (serial: string) => `Nº ${serial}`,
      alsoNow: (artist: string) => `Też teraz: ${artist}`,
    },
    a11y: {
      /** „Wilga i Fale, Scena 1 Główna, 20:15 do 21:30, w planie” */
      card: (p: {
        artist: string;
        stageNumber: number;
        stageName: string;
        start: string;
        end: string;
        inPlan: boolean;
      }) =>
        `${p.artist}, Scena ${p.stageNumber} ${p.stageName}, ${p.start} do ${p.end}` +
        (p.inPlan ? ", w planie" : ""),
      played: "zagrane",
      cardHint: "Otwiera kartę koncertu",
      add: (artist: string, stageNumber: number, start: string) =>
        `Dodaj do planu: ${artist}, Scena ${stageNumber}, ${start}`,
      addHint: "Dodaje koncert do Twojego planu. Działa bez zasięgu.",
      remove: (artist: string) => `Usuń z planu: ${artist}`,
      removeHint: "Usuwa z planu. Można cofnąć.",
      /** „Teraz gra Bursztyn Trio, Scena Doki. Zostało 37 minut.” */
      nowPass: (artist: string, stageName: string, minutes: number) =>
        `Teraz gra ${artist}, Scena ${stageName}. Zostało ${minutes} ${minutesWord(minutes)}.`,
      nowPassInPlan: "W planie.",
      progress: (percent: number) => `${percent} % koncertu`,
    },
  },

  /** C03 · ConnectionBar */
  connection: {
    online: "Online",
    offline: "Offline",
    dataFrom: (time: string) => `Dane z ${time}`,
    syncedAt: (time: string) => `Zsynchr. ${time}`,
    noData: "Brak pobranych danych",
    queued: (n: number) => `${n} w kolejce`,
    sending: (n: number) => `Wysyłanie ${n} ${messagesWord(n)}`,
    progress: (done: number, total: number) => `${done}/${total}`,
    refreshSelf: "Odświeżę sam",
    /** 200 %: one line in the 56 dp bar; the accessibilityLabel keeps the full sentence. */
    compact: {
      sending: "Wysyłanie",
      noData: "Brak danych",
    },
    a11y: {
      /** „1 wiadomość czeka na wysłanie.” / „3 wiadomości czekają na wysłanie.” */
      queued: (n: number) =>
        `${n} ${messagesWord(n)} ${plural(n, "czeka", "czekają", "czeka")} na wysłanie.`,
      /** „Wysyłanie wiadomości: 1 z 3.” */
      syncing: (done: number, total: number) =>
        `Wysyłanie wiadomości: ${done} z ${total}.`,
    },
  },

  /** C04 · MessageBubble */
  message: {
    status: {
      queued: (time: string) => `W kolejce · ${time}`,
      sending: "Wysyłanie…",
      sent: (time: string) => `Wysłana ${time}`,
      stale: (minutesQueued: number) =>
        `Nieaktualna · ${minutesQueued} min w kolejce`,
      failed: "Nie wysłano",
    },
    cancelSending: "Anuluj wysyłanie",
    sendAnyway: "Wyślij mimo to",
    retry: "Spróbuj ponownie",
    delete: "Usuń",
    a11y: {
      /** „Kuba, 21:02: Jesteśmy pod Doki…” */
      crew: (sender: string, time: string, text: string) =>
        `${sender}, ${time}: ${text}`,
      /** „Ty: Ok, za chwilę będę.” */
      own: (text: string) => `Ty: ${text}`,
      queued: "W kolejce, wyśle się sama.",
      sending: "Wysyłanie.",
      sent: (time: string) => `Wysłana o ${time}.`,
      /** statusLabel already holds „Nieaktualna · 40 min w kolejce”. */
      stale: (statusLabel: string) => `${statusLabel}, nie wyśle się sama.`,
      failed: "Nie wysłano.",
      cancelHint: "Usuwa wiadomość z kolejki. Można cofnąć.",
      sendAnywayHint: "Wysyła wiadomość, mimo że jest stara",
      retryHint: "Wysyła wiadomość jeszcze raz",
      deleteHint: "Usuwa wiadomość",
      /** C09 destructive: verb + object for the visible „Usuń”. */
      deleteLabel: "Usuń wiadomość",
      announceSent: "Wiadomość wysłana",
      announceFailed: "Nie wysłano wiadomości",
      newMessage: (sender: string) => `Nowa wiadomość od ${sender}`,
    },
  },

  /** C05 · StopCard + DepartureRow */
  transit: {
    byTimetable: "Wg rozkładu",
    leaveNow: "Wyjdź teraz",
    missed: "Nie zdążysz",
    leaveAt: (time: string) => `Wyjdź o ${time}`,
    minutes: (n: number) => `${n} min`,
    approxMinutes: (n: number) => `ok. ${n} min`,
    delay: (n: number) => `Opóźnienie · +${n} min`,
    detour: "Objazd",
    meta: (distanceM: number, walkMin: number) =>
      `${distanceM} m · ${walkMin} min`,
    kind: {
      tram: "Tramwaj",
      bus: "Autobus",
      night: "Nocny",
      skm: "SKM",
    },
    a11y: {
      kind: {
        tram: "Tramwaj",
        bus: "Autobus",
        night: "Autobus nocny",
        skm: "SKM",
      },
      /** First SKM row on a card spells the name out. */
      skmFull: "SKM, Szybka Kolej Miejska",
      /** „Tramwaj 2 w stronę Oliwa, odjazd 21:49” */
      row: (kind: string, line: string, direction: string, time: string) =>
        `${kind} ${line} w stronę ${direction}, odjazd ${time}`,
      leaveNow: "wyjdź teraz",
      missed: "nie zdążysz dojść",
      stale: "według rozkładu, bez danych na żywo",
      /** „Przystanek Plac Solidarności, 300 metrów, 4 minuty pieszo” */
      header: (name: string, meta: string) => `Przystanek ${name}, ${meta}`,
      meta: (distanceM: number, walkMin: number) =>
        `${distanceM} ${plural(distanceM, "metr", "metry", "metrów")}, ${walkMin} ${minutesWord(walkMin)} pieszo`,
      guideHint: "Prowadzi do przystanku",
    },
  },

  /** X-Stan · shared loading state */
  /** C10 · TabBar – TalkBack (titles stay in the tabs layout). */
  tabs: {
    navigation: "Główna nawigacja",
    /** „Ekipa, 3 z 5” – no „karta”: TalkBack adds the role word itself (role „tab”). */
    tab: (title: string, position: number, total: number) => `${title}, ${position} z ${total}`,
  },

  screen: {
    loading: "Wczytuję dane z telefonu…",
    /** X-Stan loadError eyebrow (Plan, karta koncertu, Prowadzenie, Namiot) – never repeats the title. */
    loadErrorEyebrow: "Błąd odczytu",
  },

  /** S04 · Plan screen */
  planScreen: {
    title: "Plan",
    /** Mon–Sun short names, index = Date.getUTCDay(). */
    weekdays: ["Nd", "Pn", "Wt", "Śr", "Czw", "Pt", "Sob"],
    /** „Pt 2.07” */
    day: (weekday: string, day: number, month: string) =>
      `${weekday} ${day}.${month}`,
    /** „Pt 2.07 · 20:03” */
    eyebrow: (day: string, time: string) => `${day} · ${time}`,
    now: (time: string) => `Teraz · ${time}`,
    next: "Dalej",
    played: (n: number) => `Zagrane · ${n}`,
    alsoNow: (artist: string, stageNumber: number) =>
      `${artist} · S${stageNumber}`,
    dayGroup: "Dzień festiwalu",
    scopeGroup: "Zakres",
    scopeAll: "Wszystko",
    scopeMine: "Mój plan",
    stageGroup: "Sceny",
    noStageConcerts: "Nic nie gra na tej scenie tego dnia",
    prepare: "Przygotuj się",
    badges: "Odznaki",
    accessibility: "Dostępność",
    login: "Logowanie",
    /** TEMP (#32): dev switch of the mock GPS – „DEV: pozycja – brama / S2”. */
    devPosition: (where: string) => `DEV: pozycja – ${where}`,
    devPositionGate: "brama",
    devPositionStage: (stageNumber: number) => `S${stageNumber}`,
    devPositionNone: "brak GPS",
    devPositionHint: "Przełącza testowy GPS: brama, scena, brak sygnału",
    /** TEMP (#32): dev link – the next mocked write fails once (rollback demo). */
    devFailNextWrite: "DEV: następny zapis – błąd",
    devFailNextWriteHint:
      "Następny zapis, na przykład check-in albo dodanie do planu, nie uda się i zostanie cofnięty",
    empty: {
      noPlanEyebrow: (day: string) => `Mój plan · ${day}`,
      noPlanTitle: "Twój plan jest pusty",
      noPlanBody:
        "Dodaj koncerty przyciskiem obok nazwy. Gdy coś będzie w planie, powiemy Ci, kiedy wyjść spod innej sceny.",
      showAll: (n: number) => `Pokaż wszystkie koncerty · ${n}`,
      noLineupEyebrow: "Brak danych",
      noLineupTitle: "Brak line-upu w telefonie",
      noLineupBody: "Line-up dla tego festiwalu nie został pobrany. Pobierz go, póki masz zasięg.",
      loadErrorTitle: "Nie udało się wczytać line-upu",
      loadErrorBody: "Odczyt line-upu z telefonu się nie udał. Spróbuj jeszcze raz – do tego nie potrzeba zasięgu.",
      retry: "Ponów",
    },
    note: {
      /** TalkBack for the short card line „Kolizja · S2 od 02:00”. */
      conflictA11y: (
        artist: string,
        stageNumber: number,
        stageName: string,
        time: string,
      ) =>
        `Kolizja z ${artist}, scena ${stageNumber}${stageName ? ` ${stageName}` : ""}, od ${time}`,
      addAnyway: "Dodaj mimo to",
      /** Short tag texts – one line at 100 % even on a 320 dp screen. */
      saveFailed: "Nie zapisano zmiany",
      removeFailed: "Nie usunięto z planu",
      concertNotFound: "Brak koncertu w line-upie",
      loadFailed: "Nie wczytano planu",
      saveFailedA11y: "Nie zapisano zmiany w planie. Spróbuj jeszcze raz.",
      removeFailedA11y: "Nie usunięto koncertu z planu. Spróbuj jeszcze raz.",
      concertNotFoundA11y: "Nie ma tego koncertu w line-upie.",
      loadFailedA11y: "Nie wczytano Twojego planu.",
      dismiss: "Zamknij komunikat",
    },
    a11y: {
      stage: (stageNumber: number, stageName: string) =>
        `Scena ${stageNumber}, ${stageName}`,
      playedHint: "Pokazuje zagrane koncerty",
      playedHideHint: "Chowa zagrane koncerty",
      addAnywayHint: "Dodaje koncert mimo kolizji z innym z planu",
    },
  },

  /** C02 · LeaveNowAlert */
  leaveNow: {
    /** Minutes until leaving: „Za 12 min · Scena Główna”, „Teraz · Scena Główna” when it is time. */
    eyebrow: (minutes: number, stageName: string) =>
      minutes <= 0
        ? `Teraz · Scena ${stageName}`
        : `Za ${minutes} min · Scena ${stageName}`,
    title: "Wyjdź teraz",
    /** „Wilga i Fale · 20:15 · 450 m”; without GPS „Wilga i Fale · 20:15”. */
    meta: (artist: string, time: string, distanceM: number | null) =>
      distanceM === null
        ? `${artist} · ${time}`
        : `${artist} · ${time} · ${distanceM} m`,
    guide: "Prowadź",
    snooze: (minutes: number) => `Za ${minutes} min`,
    snoozeLong: (minutes: number) => `Przypomnij za ${minutes} min`,
    mute: "Wycisz",
    vibrationOnly: "Tylko wibracja",
    muted: "Alerty wyciszone · widać je w planie",
    a11y: {
      /** „Wyjdź za 12 minut. Wilga i Fale na scenie Główna. 450 metrów stąd.” */
      announce: (
        artist: string,
        stageName: string,
        minutes: number,
        distanceM: number | null,
      ) =>
        (minutes <= 0
          ? "Wyjdź teraz."
          : `Wyjdź za ${minutes} ${minutesWord(minutes)}.`) +
        ` ${artist} na scenie ${stageName}.` +
        (distanceM === null
          ? ""
          : ` ${distanceM} ${plural(distanceM, "metr", "metry", "metrów")} stąd.`),
      guideHint: "Otwiera prowadzenie do sceny",
      snooze: (minutes: number) =>
        `Przypomnij za ${minutes} ${minutesWord(minutes)}`,
      snoozeHint: "Alert wróci później, jeśli zdążysz",
      snoozeDisabled: "Za mało czasu, żeby odłożyć alert",
      mute: "Wycisz alerty wyjścia",
      muteHint: "Alerty będą widoczne tylko w planie, bez dźwięku i wibracji",
      /** Alert texts as one stop, in the C02 order: nadtytuł → (tag) → tytuł → szczegóły. */
      text: {
        /** „Za 12 minut, scena Główna.” */
        eyebrow: (minutes: number, stageName: string) =>
          `Za ${minutes} ${plural(minutes, "minutę", "minuty", "minut")}, scena ${stageName}.`,
        vibrationOnly: "Tylko wibracja.",
        title: "Wyjdź teraz.",
        /** „Wilga i Fale, początek o 20:15, 450 metrów stąd.”; without GPS „Wilga i Fale, początek o 20:15.” */
        meta: (artist: string, time: string, distanceM: number | null) =>
          distanceM === null
            ? `${artist}, początek o ${time}.`
            : `${artist}, początek o ${time}, ${distanceM} ${plural(distanceM, "metr", "metry", "metrów")} stąd.`,
      },
    },
  },

  /** S06 · Crew screen */
  crewScreen: {
    title: "Ekipa",
    codeLabel: "Kod ekipy",
    /** „STK7Q4M” → „STK·7Q4M” */
    code: (code: string) => `${code.slice(0, 3)}·${code.slice(3)}`,
    members: (names: readonly string[]) => [...names, "Ty"].join(" · "),
    onlyYou: "Na razie tylko Ty",
    /** TEMP: no display name yet (#71 Q10) */
    fallbackName: "Ekipa",
    queueTitle: (n: number) =>
      `${n} ${plural(n, "czeka", "czekają", "czeka")} na wysyłkę`,
    queueBody: (n: number) =>
      n === 1 ? "Wyśle się sama przy zasięgu" : "Wyślą się same przy zasięgu",
    placeholder: "Napisz do ekipy…",
    empty: {
      title: "Brak wiadomości",
      body: (code: string) =>
        `Wyślij znajomym kod ${code}. Kto go wpisze, dołączy do czatu. Wiadomości napisane bez zasięgu poczekają w kolejce i wyślą się same.`,
      share: "Udostępnij kod",
      errorEyebrow: "Nie wczytano wiadomości",
      errorTitle: "Nie udało się otworzyć czatu",
      errorBody:
        "Wiadomości nie zostały wczytane z telefonu. Spróbuj jeszcze raz.",
      retry: "Spróbuj ponownie",
    },
    a11y: {
      /** „Kod ekipy: S T K 7 Q 4 M” */
      code: (code: string) => `Kod ekipy: ${code.split("").join(" ")}`,
      share: "Udostępnij kod ekipy",
      queue: (n: number) =>
        `${n} ${plural(n, "czeka", "czekają", "czeka")} na wysyłkę. ${n === 1 ? "Wyśle się sama" : "Wyślą się same"} przy zasięgu.`,
      input: "Wiadomość do ekipy",
      send: "Wyślij",
      sendHint: "Bez zasięgu wiadomość trafi do kolejki",
      sendDisabled: "Napisz wiadomość, żeby ją wysłać",
    },
  },

  /** S08 · Return screen */
  returnScreen: {
    title: "Powrót",
    dataFrom: (time: string) => `Dane z ${time}`,
    dataStale: "Dane nieaktualne",
    alertTitle: (title: string) => `Utrudnienia · ${title}`,
    /** „Ostatnie dane z 21:40 · 2 h 10 min temu” */
    staleTitle: (time: string, age: string) =>
      `Ostatnie dane z ${time} · ${age} temu`,
    staleBody: (time: string) =>
      `Pokazujemy rozkład, nie odjazdy na żywo. Opóźnień i zmian po ${time} nie widać.`,
    age: (hours: number, minutes: number) =>
      hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`,
    empty: {
      noDataEyebrow: "Odjazdy",
      noDataTitle: "Brak rozkładu w telefonie",
      noDataBody:
        "Odjazdy nie zostały pobrane. Pobierz je w „Przygotuj się”, póki masz zasięg.",
      prepare: "Przygotuj się",
      nothingTitle: "Dziś już nic nie odjeżdża",
      nothingBody:
        "Pierwsze odjazdy rano. Najbliższy postój taksówek: Brama 1.",
      showGate: "Pokaż bramę 1",
      locationEyebrow: "Brak lokalizacji",
      locationTitle: "Nie wiem, gdzie jesteś",
      locationBody: "Włącz lokalizację, żeby znaleźć najbliższe przystanki.",
      errorEyebrow: "Nie wczytano odjazdów",
      errorTitle: "Nie udało się wczytać odjazdów",
      errorBody:
        "Spróbuj jeszcze raz. Rozkład pobierzesz też w „Przygotuj się”.",
      retry: "Spróbuj ponownie",
    },
  },

  /** S10 · Accessibility settings */
  settings: {
    back: "Ustawienia",
    title: "Dostępność",
    preview: "Podgląd na żywo",
    contrast: {
      section: "Kontrast",
      title: "Wysoki kontrast",
      description: "Czysta czerń i biel, grubsze ramki, bez szarych opisów.",
    },
    colors: {
      section: "Kolory",
      title: "Wzory zamiast koloru",
      description:
        "Statusy dostają wzór, ramkę i dłuższy opis. Pomaga przy zaburzeniach widzenia barw.",
    },
    textSize: {
      section: "Rozmiar tekstu",
      group: "Rozmiar tekstu",
      /** E11: „A” in three sizes with the percentage under it (joined SegmentedControl). */
      letter: "A",
      standard: "100%",
      large: "150%",
      xlarge: "200%",
      a11y: {
        standard: "100 procent",
        large: "150 procent",
        xlarge: "200 procent",
      },
      description:
        "Działa razem z rozmiarem czcionki w systemie. Układ przechodzi w jedną kolumnę, nic nie przewija się w bok.",
    },
    motion: {
      section: "Ruch",
      title: "Ogranicz animacje",
      description:
        "Alert nie pulsuje, tylko ma podwójną ramkę. Ekrany zmieniają się bez przejść. Na start tak jak w systemie.",
    },
    alerts: {
      section: "Alerty „Wyjdź teraz”",
      group: "Alerty „Wyjdź teraz”",
      sound: "Dźwięk i wibracja",
      vibrate: "Tylko wibracja",
      muted: "Wyciszone · widać je tylko w Planie",
    },
    snooze: {
      section: "Odłóż alert o",
      group: "Odłóż alert o",
      option: (minutes: number) => `${minutes} min`,
      a11y: (minutes: number) => `${minutes} ${minutesWord(minutes)}`,
    },
    saveFailed: "Nie zapisano zmiany",
    saveFailedA11y:
      "Nie zapisano zmiany ustawienia. Przywrócono poprzednią wartość.",
    loadFailed: "Nie wczytano ustawień",
    loadFailedA11y: "Nie wczytano Twoich ustawień. Działają domyślne.",
    a11y: {
      back: "Wróć do ustawień",
      preview: "Podgląd: tak wygląda plan z wybranymi ustawieniami",
    },
  },

  /** S07 · Namiot + 07b prowadzenie (C06, C08, dialog) */
  tent: {
    title: "Namiot",
    /** No-break spaces: the number never stays alone on a line (E07a wraps „Zapisane / miejsca · 3”). */
    count: (n: number) => `Zapisane miejsca · ${n}`,
    otherPlaces: "Inne miejsca",
    savePosition: "Zapisz moją pozycję",
    gpsMeta: (accuracy: string) => `GPS ${accuracy} · działa bez zasięgu`,
    accuracy: (m: number) => `±${m} m`,
    defaultTentLabel: "Namiot",
    defaultPlaceLabel: (n: number) => `Miejsce ${n}`,
    type: {
      tent: "Namiot",
      meeting_point: "Punkt zbiórki",
      parking: "Parking",
      other: "Miejsce",
    },
    /** „Pt 13:20” */
    savedDay: (weekday: string, time: string) => `${weekday} ${time}`,
    savedAt: (when: string) => `Zapisano ${when}`,
    /** C08 pass band: „Twój namiot · zapisano Pt 13:20” */
    passBand: (when: string) => `Twój namiot · zapisano ${when}`,
    guideButton: "Prowadź",
    meters: (m: number) => `${m} m`,
    kilometers: (km: string) => `${km} km`,
    walk: (minutes: number) => `${minutes} min`,
    distanceWalk: (distance: string, walk: string) => `${distance} · ${walk}`,
    noDistance: "–",
    locating: "Szukam pozycji…",
    saving: "Zapisuję…",
    menu: {
      title: (label: string) => label,
      rename: "Zmień nazwę",
      delete: "Usuń",
      cancel: "Anuluj",
      nameLabel: "Nazwa miejsca",
      save: "Zapisz",
    },
    confirm: {
      title: (label: string) => `Usunąć ${label}?`,
      body: "Bez zasięgu nie da się go odtworzyć. Kompas przestanie do niego prowadzić.",
      keep: "Zostaw",
      delete: "Usuń",
    },
    empty: {
      title: "Nie masz zapisanych miejsc",
      body: "Stań przy namiocie i naciśnij „Zapisz moją pozycję”. Kompas zaprowadzi Cię z powrotem, także bez zasięgu.",
    },
    /** X-Stan: the saved places could not be read and none are in RAM. */
    loadError: {
      title: "Nie udało się wczytać miejsc",
      body: "Odczyt zapisanych miejsc z telefonu się nie udał. Spróbuj jeszcze raz – do tego nie potrzeba zasięgu.",
    },
    noLocation: {
      eyebrow: "Brak sygnału GPS",
      title: "Nie widzę twojej pozycji",
      body: "Wyjdź spod dachu i spróbuj ponownie. Zapisane miejsca zostają.",
      bodyPermission:
        "Aplikacja nie ma dostępu do lokalizacji. Włącz go w ustawieniach telefonu.",
      retry: "Spróbuj ponownie",
      openSettings: "Otwórz ustawienia",
    },
    note: {
      saveFailed: "Nie zapisano miejsca",
      removeFailed: "Nie usunięto miejsca",
      renameFailed: "Nie zmieniono nazwy",
      invalidLabel: "Nazwa: od 1 do 40 znaków",
      loadFailed: "Nie wczytano miejsc",
      saveFailedA11y: "Nie zapisano miejsca. Spróbuj jeszcze raz.",
      removeFailedA11y: "Nie usunięto miejsca. Wróciło na listę.",
      renameFailedA11y: "Nie zmieniono nazwy miejsca. Przywrócono poprzednią.",
      invalidLabelA11y: "Nazwa miejsca musi mieć od 1 do 40 znaków.",
      loadFailedA11y: "Nie wczytano zapisanych miejsc.",
      noLocationA11y: "Nie widzę twojej pozycji. Miejsce nie zostało zapisane.",
    },
    guide: {
      back: "Miejsca",
      /** Whole-screen state title (X-Stan) while the target is not known yet. */
      screenTitle: "Prowadzenie",
      eyebrow: "Prowadzenie do",
      /** E07b: the tent is titled „Twój namiot”, its name goes to the line under the distance. */
      tentTitle: "Twój namiot",
      showOnMap: "Pokaż na mapie",
      holdFlat: "Trzymaj telefon płasko · kompas OK",
      notFoundEyebrow: "Prowadzenie",
      notFoundTitle: "Nie ma takiego miejsca",
      notFoundBody: "Miejsce zostało usunięte. Wróć do listy i wybierz inne.",
      loadErrorTitle: "Nie udało się otworzyć prowadzenia",
      loadErrorBody: "Odczyt zapisanych miejsc z telefonu się nie udał. Spróbuj jeszcze raz – do tego nie potrzeba zasięgu.",
      retry: "Ponów",
    },
    /** C06 · CompassArrow – texts inside and under the ring. */
    compass: {
      north: "N",
      near: (distance: string) => `Blisko · ${distance}`,
      nearBody: "Poniżej 20 m strzałka znika, rozglądaj się",
      calibrating: "Kalibracja",
      calibratingBody: "Zakreśl telefonem ósemkę w powietrzu",
      noHeading: "Brak kompasu",
      noHeadingBody: "Kierunek pokażemy na mapie",
      locating: "Szukam pozycji…",
      locatingBody: "Na otwartej przestrzeni GPS złapie szybciej",
      noFix: "Brak sygnału GPS",
      noFixBody: "Nie widzę twojej pozycji. Wyjdź spod dachu i spróbuj ponownie",
      meta: (description: string, accuracy: string) => `${description} · ${accuracy}`,
    },
    a11y: {
      metersSpoken: (m: number) =>
        `${m} ${plural(m, "metr", "metry", "metrów")}`,
      kilometersSpoken: (km: string) => `${km} kilometra`,
      minutesSpoken: (minutes: number) => `${minutes} ${minutesWord(minutes)}`,
      walkSpoken: (minutes: number) =>
        `około ${minutes} ${minutesWord(minutes)} pieszo`,
      /** „Namiot, Punkt zbiórki, 240 metrów, około 3 minuty pieszo” */
      row: (label: string, type: string, distance: string | null) =>
        label +
        (type ? `, ${type}` : "") +
        (distance === null ? "" : `, ${distance}`),
      /** C08: „Twój namiot, Pole C, rząd 4. Zielony namiot… 240 metrów, 3 minuty.” (no description yet) */
      pass: (label: string, description: string, distance: string | null) =>
        `Twój namiot, ${label}.` +
        (description ? ` ${description}.` : "") +
        (distance === null ? "" : ` ${distance}.`),
      /** Row: „…, zapisuję”; pass (ends with a sentence): „… Zapisuję.” */
      withSaving: (label: string, sentence: boolean) =>
        sentence ? `${label} Zapisuję.` : `${label}, zapisuję`,
      rowHint: "Otwiera prowadzenie kompasem",
      more: (label: string) => `Więcej: ${label}`,
      moreHint: "Zmiana nazwy albo usunięcie",
      deleteAction: "Usuń",
      renameAction: "Zmień nazwę",
      /** C09 destructive: verb + object – „Usuń Parking P2” for the visible „Usuń”. */
      deletePlace: (label: string) => `Usuń ${label}`,
      saveHint: "Zapisuje miejsce, w którym stoisz. Działa bez zasięgu.",
      guideHint: "Otwiera prowadzenie kompasem",
      /** C06 */
      straight: "prosto",
      turn: (side: "right" | "left", degrees: number) =>
        `skręć w ${side === "right" ? "prawo" : "lewo"} o ${degrees} ${plural(degrees, "stopień", "stopnie", "stopni")}`,
      compassGuiding: (label: string, distance: string, direction: string) =>
        `${label}: ${distance}, ${direction}`,
      compassNear: (distance: string) =>
        `Jesteś blisko, ${distance}. Rozglądaj się.`,
      compassCalibrating: "Kalibracja kompasu. Zakreśl telefonem ósemkę.",
      compassLocating: "Szukam pozycji GPS. Na otwartej przestrzeni pójdzie szybciej.",
      compassNoFix: "Brak sygnału GPS. Nie widzę twojej pozycji. Wyjdź spod dachu i spróbuj ponownie.",
      retryPositionHint: "Jeszcze raz szuka pozycji GPS",
      compassNoHeading: (target: string | null) =>
        "Brak kompasu. Kierunek pokażemy na mapie." +
        (target === null ? "" : ` ${target}.`),
      compassTarget: (label: string, distance: string) =>
        `${label}: ${distance}`,
      back: "Wróć do listy miejsc",
      mapHint: "Otwiera mapę festiwalu",
    },
  },

  /** S05 · Karta koncertu (modal) + DistanceGauge + CheckInRange */
  concert: {
    close: "Zamknij",
    /** Pass band: „S1 · Scena Główna · teraz” / „… · za 2 h 12 min” / „… · zagrane”. */
    band: (stageNumber: number, stageName: string, when: string) =>
      `S${stageNumber} · Scena ${stageName} · ${when}`,
    now: "teraz",
    played: "zagrane",
    startsIn: (hours: number, minutes: number) =>
      hours > 0 ? `za ${hours} h ${minutes} min` : `za ${minutes} min`,
    /** „Pt 2.07 · 20:15–21:30” */
    when: (day: string, range: string) => `${day} · ${range}`,
    /** Length before the concert: „90 min”. */
    duration: (minutes: number) => `${minutes} min`,
    /** „Kolizja · Hanna Sieradz, S2 do 22:30” */
    conflict: (artist: string, stageNumber: number, end: string) =>
      `Kolizja · ${artist}, S${stageNumber} do ${end}`,
    inRange: "W zasięgu check-inu",
    walk: (minutes: number) => `${minutes} min pieszo`,
    guide: "Prowadź",
    locating: "Szukam pozycji…",
    noPermission: "Brak dostępu do lokalizacji",
    retry: "Spróbuj ponownie",
    openSettings: "Otwórz ustawienia",
    addToPlan: "Dodaj do planu",
    inPlan: "W planie",
    checkIn: "Check-in",
    checkedIn: "Zameldowano",
    /** CheckInRange title: „Podejdź bliżej · check-in od 50 m”. */
    tooFar: (radius: number) => `Podejdź bliżej · check-in od ${radius} m`,
    rangeStage: (radius: number) => `Scena · ${radius} m`,
    rangeYou: (distance: string) => `Ty · ${distance}`,
    reason: {
      noLocation: "Check-in potrzebuje Twojej pozycji GPS.",
      notYet: (minutes: number) =>
        `Check-in otworzy się ${minutes} min przed koncertem.`,
      ended: "Koncert się skończył – check-in jest zamknięty.",
    },
    /** Rollback of a check-in (StatusTag error, short – one line at 100 %). */
    error: {
      tooFar: (distance: string) => `Za daleko od sceny · ${distance}`,
      closed: "Check-in zamknięty",
      locationUnavailable: "Brak pozycji GPS",
      saveFailed: "Nie zapisano check-inu",
    },
    explainLead: "Check-in",
    explainFull:
      " to potwierdzenie, że jesteś pod sceną. Działa do 50 m od niej, zapisuje się bez sieci i liczy się do odznak.",
    explainShort:
      " to potwierdzenie, że jesteś pod sceną. Liczy się do odznak.",
    notFound: {
      title: "Koncert",
      eyebrow: "Nie znaleziono",
      heading: "Tego koncertu nie ma",
      body: "Mógł zostać odwołany. Odśwież dane przy zasięgu.",
      back: "Wróć do planu",
    },
    /** Line-up read failed: the concert may exist, it just could not be read. */
    loadError: {
      heading: "Nie udało się otworzyć koncertu",
      body: "Odczyt line-upu z telefonu się nie udał. Spróbuj jeszcze raz albo wróć do planu.",
      retry: "Ponów",
    },
    a11y: {
      /** „Wilga i Fale. Scena 1 Główna, teraz, 20:15 do 21:30, zostało 68 minut.” */
      passNow: (
        artist: string,
        stageNumber: number,
        stageName: string,
        start: string,
        end: string,
        minutes: number,
      ) =>
        `${artist}. Scena ${stageNumber} ${stageName}, teraz, ${start} do ${end}, zostało ${minutes} ${minutesWord(minutes)}.`,
      /** „Northern Atlas. Scena 1 Główna, za 2 godziny 12 minut, 22:15 do 23:45, 90 minut.” */
      passUpcoming: (
        artist: string,
        stageNumber: number,
        stageName: string,
        start: string,
        end: string,
        hours: number,
        minutes: number,
        length: number,
      ) =>
        `${artist}. Scena ${stageNumber} ${stageName}, za ` +
        (hours > 0
          ? `${hours} ${plural(hours, "godzinę", "godziny", "godzin")} `
          : "") +
        `${minutes} ${minutesWord(minutes)}, ${start} do ${end}, ${length} ${minutesWord(length)}.`,
      passPlayed: (
        artist: string,
        stageNumber: number,
        stageName: string,
        start: string,
        end: string,
      ) =>
        `${artist}. Scena ${stageNumber} ${stageName}, zagrane, ${start} do ${end}.`,
      conflict: (
        artist: string,
        stageNumber: number,
        stageName: string,
        end: string,
      ) => `Kolizja z ${artist}, scena ${stageNumber} ${stageName}, do ${end}.`,
      /** „Odległość od sceny: 30 metrów. W zasięgu check-inu.” */
      gaugeInRange: (distance: string) =>
        `Odległość od sceny: ${distance}. W zasięgu check-inu.`,
      /** „Odległość od sceny: 450 metrów. Podejdź bliżej, check-in od 50 metrów.” */
      gaugeTooFar: (distance: string, radius: number) =>
        `Odległość od sceny: ${distance}. Podejdź bliżej, check-in od ${radius} metrów.`,
      gaugeLocating: "Odległość od sceny: szukam pozycji.",
      gaugeNoPermission:
        "Odległość od sceny nieznana. Aplikacja nie ma dostępu do lokalizacji.",
      guideHint: "Otwiera mapę festiwalu",
      retryHint: "Szuka Twojej pozycji jeszcze raz",
      settingsHint: "Otwiera ustawienia telefonu",
      checkInHint: "Zapisuje, że jesteś pod sceną. Działa bez zasięgu.",
      /** Hint of the disabled button when too far – the range bar is hidden from TalkBack. */
      tooFarHint: (distance: string, radius: number) =>
        `Podejdź bliżej, check-in od ${radius} metrów. Jesteś ${distance} od sceny.`,
      checkedIn: "Zameldowano pod sceną.",
      tooFarError: (distance: string) =>
        `Check-in nie zapisany: jesteś za daleko od sceny, ${distance}.`,
      closedError: "Check-in nie zapisany: okno check-inu jest zamknięte.",
      locationError: "Check-in nie zapisany: brak pozycji GPS.",
      saveFailedError: "Nie zapisano check-inu. Spróbuj jeszcze raz.",
      notFoundBack: "Zamyka kartę i wraca do planu",
    },
  },

  /** S01 · Logowanie / Rejestracja */
  auth: {
    wordmark: "Backstage",
    pass: {
      band: "All access",
      dates: "2–4.07.2027",
      name: "Stocznia Sound 2027",
      place: "Gdańsk · Tereny Stoczni",
      serial: "Nº ———",
      a11y: "Przepustka: Stocznia Sound 2027, 2–4 lipca 2027, Gdańsk, Tereny Stoczni",
    },
    modeGroup: "Logowanie albo rejestracja",
    loginTab: "Logowanie",
    registerTab: "Rejestracja",
    loginTabA11y: "Logowanie, karta 1 z 2",
    registerTabA11y: "Rejestracja, karta 2 z 2",
    loginLabel: "Login",
    loginLabelRegister: "Login · widzi go twoja ekipa",
    passwordLabel: "Hasło",
    repeatLabel: "Powtórz hasło",
    checkMinLength: "min. 8 znaków",
    checkDigit: "cyfra",
    submitLogin: "Zaloguj",
    submitRegister: "Załóż konto",
    submitting: "Sprawdzam dane…",
    forgotPassword: "Nie pamiętasz hasła?",
    hintLogin:
      "Logowanie wymaga zasięgu. Potem plan, mapa i odjazdy działają bez sieci.",
    hintRegister:
      "Po założeniu konta pobierzesz dane wydarzenia, póki masz zasięg.",
    error: {
      loginEmpty: "Wpisz login.",
      passwordEmpty: "Wpisz hasło.",
      passwordsDiffer: "Hasła się różnią",
      invalidCredentials:
        "Login albo hasło się nie zgadzają. Sprawdź oba pola i spróbuj ponownie.",
      loginTaken: "Ten login jest zajęty. Wybierz inny.",
      unknown: "Nie udało się. Spróbuj ponownie.",
    },
    a11y: {
      showPassword: "Pokaż hasło",
      hidePassword: "Ukryj hasło",
      /** „Hasło, hasło ukryte” – TalkBack adds „pole edycji” itself. */
      passwordHidden: (label: string) => `${label}, hasło ukryte`,
      withError: (label: string, error: string) => `${label}. Błąd: ${error}`,
      check: (label: string, met: boolean) =>
        `${label}: ${met ? "spełnione" : "niespełnione"}`,
      /** Password field after a failed register attempt: „Brakuje: min. 8 znaków, cyfra”. */
      missing: (labels: readonly string[]) => `Brakuje: ${labels.join(", ")}`,
      forgotHint: "Otwiera stronę resetu hasła",
    },
  },

  /** S09 · Odznaki (C07 BadgeItem, CheckInRow) */
  badgesScreen: {
    /** BadgeCode → name. A soft hyphen (U+00AD) marks the only place where a long name may break (E09 „PRZYGO-TOWANY”). */
    name: {
      prepared: "Przygo\u00ADtowany",
      night_owl: "Nocny marek",
      all_three_days: "Wszystkie 3 dni",
      three_stages: "Trzy sceny",
    },
    /** Short condition on a not-yet-earned tile (E09) and its TalkBack sentence. */
    condition: {
      prepared: "Pobierz przed startem",
      night_owl: "Check-in po 1:00",
    },
    conditionA11y: {
      prepared: "Pobierz dane festiwalu przed jego startem",
      night_owl: "Check-in po 1:00",
    },
    /** „2/3 sceny”, „1/3 dni” – the unit agrees with the goal. */
    progress: (done: number, goal: number, unit: string) =>
      `${done}/${goal} ${unit}`,
    stagesUnit: (goal: number) => plural(goal, "scena", "sceny", "scen"),
    daysUnit: (goal: number) => plural(goal, "dzień", "dni", "dni"),
    /** „Pt 19:58” */
    dayTime: (weekday: string, time: string) => `${weekday} ${time}`,
    newTag: "Nowe",
    /** „3 z 6” */
    counter: (earned: number, total: number) => `${earned} z ${total}`,
    checkInsHeader: (n: number) => `Koncerty z check-inem · ${n}`,
    /** S09 meta: „S1 Główna · Pt 20:22” */
    stageMeta: (stageCode: string, stageName: string, when: string) =>
      `${stageCode} ${stageName} · ${when}`,
    a11y: {
      /** Full names, index = Date.getUTCDay(). */
      weekdays: [
        "niedziela",
        "poniedziałek",
        "wtorek",
        "środa",
        "czwartek",
        "piątek",
        "sobota",
      ],
      /** Genitive month names, index = month − 1. */
      months: [
        "stycznia",
        "lutego",
        "marca",
        "kwietnia",
        "maja",
        "czerwca",
        "lipca",
        "sierpnia",
        "września",
        "października",
        "listopada",
        "grudnia",
      ],
      /** „piątek 19:58” */
      dayTime: (weekday: string, time: string) => `${weekday} ${time}`,
      /** „czwartek 1 lipca” */
      date: (weekday: string, day: number, month: string) =>
        `${weekday} ${day} ${month}`,
      /** „Pierwszy check-in, zdobyta, piątek 19:58”; no date → „…, zdobyta”. */
      earned: (name: string, when: string | null) =>
        when === null ? `${name}, zdobyta` : `${name}, zdobyta, ${when}`,
      /**
       * „Nocny marek, niezdobyta. Check-in po 1:00. Postęp: 0 z 1”
       * „Trzy sceny, niezdobyta. Postęp: 2 z 3 sceny”
       */
      notEarned: (
        name: string,
        condition: string | null,
        done: number,
        goal: number,
        unit: string | null,
      ) =>
        `${name}, niezdobyta.${condition === null ? "" : ` ${condition}.`} Postęp: ${done} z ${goal}${unit === null ? "" : ` ${unit}`}`,
      newBadge: (name: string) => `Nowa odznaka: ${name}`,
      /** The „NOWE” tag is part of the tile label (StatusTag is never read on its own). */
      withNew: (label: string) => `${label}, nowa`,
      /** „Odznaki. 3 z 6, Stocznia Sound” – the screen header has accessibilityRole="header", TalkBack adds „nagłówek”. */
      header: (counter: string, eventName: string | null) =>
        eventName === null || eventName === ""
          ? `Odznaki. ${counter}`
          : `Odznaki. ${counter}, ${eventName}`,
      /** „Wilga i Fale, Scena 1 Główna, piątek 20:22” */
      checkIn: (artist: string, stage: string | null, when: string | null) =>
        [artist, stage, when]
          .filter((part): part is string => part !== null)
          .join(", "),
      stage: (stageNumber: number, stageName: string) =>
        `Scena ${stageNumber} ${stageName}`,
    },
    /** S09 screen */
    title: "Odznaki",
    back: "Plan",
    /** „Check-in to potwierdzenie, że jesteś pod sceną (do 50 m od niej). Działa bez zasięgu.” */
    definition: (meters: number) =>
      `Check-in to potwierdzenie, że jesteś pod sceną (do ${meters} m od niej). Działa bez zasięgu.`,
    empty: {
      /** „Odznaki · 0 z 6” */
      eyebrow: (counter: string) => `Odznaki · ${counter}`,
      title: "Jeszcze bez odznak",
      body: "Odznaki zdobywasz check-inem pod sceną. Pierwszą dostaniesz za pobranie danych w „Przygotuj się”.",
      prepare: "Przygotuj się",
    },
    error: {
      eyebrow: "Nie wczytano odznak",
      title: "Nie udało się wczytać odznak",
      body: "Odznaki liczą się w telefonie, bez zasięgu. Spróbuj jeszcze raz.",
      retry: "Ponów",
    },
    screenA11y: {
      back: "Wraca do planu",
      /** Several badges at once: one announcement, so TalkBack does not cut the earlier ones off. */
      newBadges: (names: readonly string[]) =>
        `Nowe odznaki: ${names.join(", ")}`,
    },
  },

  /** S02 · Przygotuj się (E02a–c, E10d). One package download (EventPackageDownloader). */
  prepare: {
    title: "Przygotuj się",
    body: {
      // No „mapę terenu”: the map and the site plan ship in the app (PR #45 review).
      start:
        "Pobierz dane, póki masz sieć: line-up (listę koncertów), przystanki, odjazdy i pogodę. Na terenie stoczni zasięg potrafi zniknąć na długo.",
      downloading:
        "Pobieranie trwa też po zamknięciu okna. Nie wyłączaj Wi-Fi.",
    },
    close: "Zamknij",
    closeWhileDownloading: "Zamknij, pobieranie trwa dalej",
    dataset: {
      lineup: "Line-up",
      stops: "Przystanki",
      departures: "Odjazdy",
      weather: "Pogoda",
    },
    /** „przy …” – the row in the locative case (E10d banner). */
    datasetLocative: {
      lineup: "line-upie",
      stops: "przystankach",
      departures: "odjazdach",
      weather: "pogodzie",
    },
    /** E10d: the transaction failed after every row was fetched. */
    savingLocative: "zapisie danych",
    /**
     * TODO(#32): the timetable range and the forecast length are not in the
     * package info – fixed until the package carries them.
     */
    datasetExtra: {
      departures: "rozkład 2–4.07",
      weather: "prognoza 3 dni",
    },
    meta: {
      notDownloaded: "nie pobrano",
      /** Row fetched, the package is not saved yet. */
      downloaded: "pobrano",
      downloadedAt: (when: string) => `pobrano ${when}`,
      today: (time: string) => `dziś ${time}`,
      dateTime: (date: string, time: string) => `${date}, ${time}`,
      day: (day: number, month: string) => `${day}.${month}`,
      /** E10d: the row the download broke at (C13 „Błąd”). */
      notSaved: "nie zapisano",
    },
    /** Right column of DatasetRow (C13). Uppercase comes from the text style. */
    row: {
      waiting: "Czeka",
      downloading: "Pobiera",
      stale: "Stare",
      failed: "Błąd",
      missing: "–",
    },
    a11y: {
      row: (name: string, parts: readonly string[]) =>
        [name, ...parts].join(", "),
      waiting: "czeka",
      downloading: "pobieranie",
      stale: "stare dane",
      failed: "błąd",
      count: (n: number) => `${n} ${plural(n, "zbiór", "zbiory", "zbiorów")}`,
      ready: (band: string, title: string, meta: string) =>
        meta === "" ? `${title}. ${band}.` : `${title}. ${band}. ${meta}.`,
      banner: (title: string, body: string) => `${title}. ${body}`,
      /** ProgressSummary, one TalkBack stop. */
      summaryDownloading: (done: number, total: number, percent: number) =>
        `Pobrano ${done} z ${total} zbiorów, ${percent} procent`,
      summarySaving: (percent: number) =>
        `Zapisywanie danych, ${percent} procent`,
      summaryStoppedAt: (percent: number) =>
        `Przerwano przy ${percent} procent`,
    },
    /** Line over the list; the percent = steps done / all steps of the package download. */
    summary: {
      count: (n: number) => `Zbiory · ${n}`,
      done: (done: number, total: number) => `${done} z ${total} gotowe`,
      saving: "Zapisywanie…",
      stoppedAt: (percent: number) => `Przerwano przy ${percent}%`,
      percent: (n: number) => `${n}%`,
    },
    action: {
      start: "Pobierz dane wydarzenia",
      startCaption: "Najlepiej przez Wi-Fi",
      stop: "Przerwij pobieranie",
      stopCaption: (hasPrevious: boolean) =>
        hasPrevious
          ? "Przerwanie niczego nie zapisze · działają dane z poprzedniego pobrania"
          : "Przerwanie niczego nie zapisze",
      /** After „Przerwij”: the same button as start, from the beginning. */
      restartCaption: "Zacznie od początku · najlepiej przez Wi-Fi",
      retry: "Ponów",
      retryCaption: (hasPrevious: boolean) =>
        hasPrevious
          ? "Zacznie od początku · działają dane z poprzedniego pobrania"
          : "Zacznie od początku",
      toPlan: "Do planu",
      toPlanCaption: "Odśwież rano, jeśli line-up się zmieni",
    },
    /** Plain notice over the list after „Przerwij pobieranie” – not an error. */
    stopped: (hasPrevious: boolean) =>
      hasPrevious
        ? "Pobieranie przerwane. Nic nie zostało zapisane. Działają dane z poprzedniego pobrania."
        : "Pobieranie przerwane. Nic nie zostało zapisane.",
    /** E10d: one transaction, so nothing of the download is on the phone. */
    banner: {
      title: "Pobieranie przerwane",
      network: (where: string, percent: number, hasPrevious: boolean) =>
        `Połączenie zerwało się przy ${where} (${percent}%). ${
          hasPrevious
            ? "Nic nie zostało zapisane – działają dane z poprzedniego pobrania."
            : "Nic nie zostało zapisane. Spróbuj ponownie, gdy będzie zasięg."
        }`,
      unknown: (where: string, percent: number, hasPrevious: boolean) =>
        `Coś poszło nie tak przy ${where} (${percent}%). ${
          hasPrevious
            ? "Nic nie zostało zapisane – działają dane z poprzedniego pobrania."
            : "Nic nie zostało zapisane. Spróbuj ponownie."
        }`,
    },
    ready: {
      /** „4/4 zbiorów” reads „4 z 4 zbiorów” – always the genitive plural. */
      band: (done: number, total: number) => `${done}/${total} zbiorów`,
      title: "Gotowe do pracy offline",
      meta: (when: string) => `Aktualne na ${when}`,
    },
    offline: {
      eyebrow: "Brak zasięgu",
      title: "Pobieranie niemożliwe",
      body: "Pobrane zbiory działają. Resztę pobierzesz, gdy wróci sieć.",
      action: "Pobierz samo, gdy wróci zasięg",
    },
    loadFailed: {
      eyebrow: "Błąd odczytu",
      title: "Nie udało się wczytać zbiorów",
      body: "Dane w telefonie są bezpieczne. Spróbuj jeszcze raz.",
      retry: "Spróbuj ponownie",
    },
  },

  /** S02 part C: ConnectionBar while downloading, auto-download, TalkBack announcements. */
  dataPack: {
    bar: {
      /** E02b: „Pobieranie danych 2/4”. */
      downloading: "Pobieranie danych",
      a11y: (done: number, total: number) =>
        `Pobieranie danych: ${done} z ${total}.`,
    },
    /** Offline variant, armed – not on the boards. */
    autoStart: {
      disarm: "Nie pobieraj samo",
      armedCaption: "Pobieranie ruszy samo, gdy wróci zasięg",
    },
    /** Grammatical gender of the dataset names, for „pobrany / pobrana / pobrane”. */
    datasetGender: {
      lineup: "m",
      stops: "pl",
      departures: "pl",
      weather: "f",
    },
    announce: {
      started: "Pobieranie rozpoczęte.",
      datasetDone: (
        name: string,
        gender: "m" | "f" | "pl",
        done: number,
        total: number,
      ) =>
        `${name} ${gender === "m" ? "pobrany" : gender === "f" ? "pobrana" : "pobrane"}. ${done} z ${total} gotowe.`,
      saving: "Zapisywanie danych.",
      stopped: "Pobieranie przerwane. Nic nie zostało zapisane.",
      complete: "Wszystkie zbiory pobrane. Gotowe do pracy offline.",
    },
  },

  /** TEMP until #32: dev panel on S02 (only in __DEV__ builds). */
  dev: {
    title: "Dev",
    failAtDepartures: "Zerwij przy odjazdach",
    slow: "Wolno",
    fast: "Szybko",
    goOffline: "Offline",
    goOnline: "Online",
    resetMock: "Reset mocka",
    saveDespiteAbort: "Zapisz mimo przerwania",
    a11y: {
      failAtDepartures: "Dev: zerwij połączenie przy pobieraniu odjazdów",
      saveDespiteAbort:
        "Dev: następne pobieranie zapisze paczkę mimo przerwania",
      speed: (fast: boolean) =>
        fast
          ? "Dev: szybkie pobieranie, krok co 0,2 sekundy"
          : "Dev: wolne pobieranie, krok co 2 sekundy",
      network: (online: boolean) =>
        online ? "Dev: przełącz na offline" : "Dev: przełącz na online",
      resetMock: "Dev: przywróć mock do stanu startowego",
    },
  },
} as const;
