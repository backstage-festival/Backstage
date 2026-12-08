import type { ReactNode } from "react";

import type { TextStyleName } from "@/theme/theme";

/**
 * Component props – exactly as on the C boards (C01, C03, C04, C05, C09, C11).
 * UI-only types (TransitKind, StageId, IconName) live here, not in src/domain.
 */

/* ------------------------------------------------------------------ */
/* Shared UI types                                                      */
/* ------------------------------------------------------------------ */

/** Not in the domain – derived from Departure.routeName by the view mapper. */
export type TransitKind = "tram" | "bus" | "night" | "skm";

export type StageId = "s1" | "s2" | "s3";

/** The 41 interface icons (H04). */
export const ICON_NAMES = [
  "plan",
  "map",
  "crew",
  "tent",
  "return",
  "tram",
  "add",
  "minus",
  "inPlan",
  "close",
  "warning",
  "signal",
  "noSignal",
  "sync",
  "clock",
  "pin",
  "arrowRight",
  "arrowLeft",
  "chevronRight",
  "chevronDown",
  "download",
  "share",
  "bell",
  "bellOff",
  "eye",
  "eyeOff",
  "weather",
  "locate",
  "north",
  "navArrow",
  "flag",
  "parking",
  "moon",
  "calendar",
  "stage",
  "toilet",
  "water",
  "medical",
  "gate",
  "food",
  "more",
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/* ------------------------------------------------------------------ */
/* C01 · PerformanceCard + NowPass                                      */
/* ------------------------------------------------------------------ */

export type PerformanceCardState = "default" | "inPlan" | "conflict" | "played";

export interface PerformanceCardProps {
  id: string;
  artist: string;
  stage: StageId; // 's1' | 's2' | 's3'
  stageName: string; // „Główna”
  start: string; // „20:15”
  end: string; // „21:30”
  state: PerformanceCardState;
  statusLine?: string; // „Kolizja · S1 od 22:15”
  onPress: (id: string) => void; // opens the modal
  onTogglePlan: (id: string) => void; // optimistic
  /** false hides the add / remove button (S10 preview). Default true. */
  showPlanToggle?: boolean;
  testID?: string;
}

export interface NowPassProps {
  id: string;
  artist: string;
  stage: StageId;
  stageName: string;
  range: string;
  remainingMin: number;
  progress: number; // 0–1
  serial: string;
  inPlan: boolean;
  alsoNow?: string;
  accentSuppressed: boolean; // alert on screen
  onPress: (id: string) => void;
}

/* ------------------------------------------------------------------ */
/* C03 · ConnectionBar                                                  */
/* ------------------------------------------------------------------ */

export type ConnectionBarState = "online" | "offline" | "syncing" | "noData";

/** What „syncing” means: sending queued messages or downloading the event datasets (S02). */
export type ConnectionBarSyncKind = "messages" | "datasets";

export interface ConnectionBarProps {
  state: ConnectionBarState;
  detail: string; // „Dane z 14:05”
  /** 200 %: shorter detail for the one-line bar („14:05”); default `detail`. */
  compactDetail?: string;
  queued: number;
  syncProgress?: { done: number; total: number };
  trailing?: string; // „Odświeżę sam”
  /** Default "messages" („Wysyłanie 3 wiadomości”); "datasets" = „Pobieranie danych 2/5” (E02b). */
  syncKind?: ConnectionBarSyncKind;
  /** Default true. false = no live region – the screen announces on its own (S02 modal). */
  announce?: boolean;
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* C04 · MessageBubble                                                  */
/* ------------------------------------------------------------------ */

export type MessageStatus = "queued" | "sending" | "sent" | "stale" | "failed";
export type MessageAuthor = "me" | "crew";

export interface MessageBubbleProps {
  id: string;
  author: MessageAuthor;
  senderName?: string; // only 'crew'
  time: string;
  text: string;
  status?: MessageStatus; // only 'me'
  statusLabel?: string; // „W kolejce · 21:48”
  onCancel?: (id: string) => void; // queued
  onSendAnyway?: (id: string) => void; // stale
  onRetry?: (id: string) => void; // failed – „Spróbuj ponownie”
  onDelete?: (id: string) => void; // stale | failed
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* C05 · StopCard + DepartureRow                                        */
/* ------------------------------------------------------------------ */

export type DepartureState = "missed" | "leaveNow" | "leaveAt" | "later";
export type DataFreshness = "live" | "stale";

export interface DepartureRowProps {
  line: string;
  kind: TransitKind;
  direction: string;
  time: string; // „21:49”
  inMinutes: string; // „4 min” / „ok. 8 min”
  state: DepartureState;
  note?: string; // „Wyjdź o 21:58”
  freshness: DataFreshness;
}

export interface StopCardProps {
  name: string;
  meta: string;
  freshness: DataFreshness;
  departures: readonly DepartureRowProps[];
  onGuide: () => void;
}

/* ------------------------------------------------------------------ */
/* C09 · Button + IconButton                                            */
/* ------------------------------------------------------------------ */

/** link = mono text button, left-aligned, no padding (S01 „Nie pamiętasz hasła?”, „← Miejsca”). */
export type ButtonVariant = "primary" | "secondary" | "destructive" | "ghost" | "link";
export type ButtonSurface = "dark" | "laminate" | "accent";

export interface ButtonProps {
  label: string;
  variant: ButtonVariant;
  surface: ButtonSurface;
  icon?: IconName;
  disabled: boolean;
  /** Shown under the disabled button and read as its hint. Leave it out when the screen already shows the reason. */
  disabledReason?: string;
  width: "fill" | "hug";
  /** Read by TalkBack; when disabled without disabledReason it carries the reason (no visible text). */
  accessibilityHint?: string;
  /**
   * TalkBack label when the visible word is not enough – C09 destructive:
   * verb + object („Usuń Parking P2” for a visible „Usuń”). Default: label.
   */
  accessibilityLabel?: string;
  /** link only: underlined label (S01). */
  underline?: boolean;
  /** Toggle that is on (S05 „W planie”): read as „wybrany”; secondary on dark gets the laminate fill. */
  selected?: boolean;
  onPress: () => void;
}

export interface IconButtonProps {
  icon: IconName;
  accessibilityLabel: string; // required
  accessibilityHint?: string;
  selected?: boolean;
  /** Accent fill on a dark surface (Composer send, S06). */
  emphasis?: "accent";
  /** No frame, only the icon in the 48 × 48 field (S01 eye, C08 ⋯). */
  bare?: boolean;
  surface: ButtonSurface;
  disabled: boolean;
  onPress: () => void;
}

/* ------------------------------------------------------------------ */
/* C10 · TabBar + CountBadge                                            */
/* ------------------------------------------------------------------ */

export type TabId = "plan" | "map" | "crew" | "tent" | "return";

/** count = accent fill; queued = dashed frame like offline; new = laminate „NOWE”. */
export type CountBadgeTone = "count" | "queued" | "new";

export interface CountBadgeProps {
  value: number;
  tone: CountBadgeTone;
  /** Above it the badge shows „max+”. Default 9 („9+”). */
  max?: number;
}

export interface TabBarItem {
  id: TabId;
  label: string;
  icon: IconName;
  badge?: { value: number; tone: CountBadgeTone };
}

/** No textSize prop (unlike the C10 board): the level comes from useTheme().level. */
export interface TabBarProps {
  items: readonly TabBarItem[];
  active: TabId;
  onSelect: (id: TabId) => void;
}

/* ------------------------------------------------------------------ */
/* C11 · StatusTag                                                      */
/* ------------------------------------------------------------------ */

export type StatusTagTone =
  | "neutral"
  | "laminate"
  | "accent"
  | "success"
  | "warning"
  | "error"
  | "offline";

export interface StatusTagProps {
  label: string;
  tone: StatusTagTone;
  icon?: IconName;
  fill: "solid" | "outline" | "dashed";
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* C12 · EmptyState                                                     */
/* ------------------------------------------------------------------ */

/** Board kinds + `loadError` (data could not be read, X-Stan „Błąd”). */
export type EmptyStateKind =
  | "noPlan"
  | "noMessages"
  | "noData"
  | "downloadError"
  | "noPlaces"
  | "noDepartures"
  | "noBadges"
  | "loadError";

export interface EmptyStateAction {
  label: string;
  onPress: () => void;
  /** Accent fill (C12 „Udostępnij kod”, „Ponów”); outline otherwise. */
  prominent?: boolean;
  icon?: IconName;
  disabledReason?: string;
}

export interface EmptyStateProps {
  kind: EmptyStateKind;
  eyebrow?: string;
  title: string;
  body: string;
  primary?: EmptyStateAction;
  secondary?: Omit<EmptyStateAction, "prominent" | "disabledReason">;
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* C13 · SegmentedControl                                               */
/* ------------------------------------------------------------------ */

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  accessibilityLabel?: string;
  /** joined only: second line under the label (S10 „100%”). */
  sublabel?: string;
  /** joined only: text style of the label (S10 „A” in three sizes). */
  labelStyle?: TextStyleName;
}

export interface SegmentedControlProps<T extends string> {
  groupLabel: string; // „Dzień festiwalu”
  options: readonly SegmentedOption<T>[];
  mode: "single" | "multi";
  value: readonly T[];
  /** joined = one frame, segments without gaps (S01, S10 text size). */
  look: "dayTabs" | "chips" | "stageToggles" | "joined";
  /** single only: „tab” for switching screen parts (S01 Logowanie / Rejestracja). Default radio. */
  segmentRole?: "radio" | "tab";
  onChange: (value: readonly T[]) => void;
}

/* ------------------------------------------------------------------ */
/* C02 · LeaveNowAlert                                                  */
/* ------------------------------------------------------------------ */

export type LeaveNowAlertMode = "soundAndVibration" | "vibrationOnly" | "muted";
export type LeaveNowAlertKind = "stage" | "transit";

/** C02 props without `animate` – the pulse comes with #34. */
export interface LeaveNowAlertProps {
  kind: LeaveNowAlertKind;
  eyebrow: string; // „Za 12 min · Scena Główna”
  meta: string; // „Wilga i Fale · 20:15 · 450 m”
  /** Read once when the alert appears (C02 „ogłoszenie”). */
  announcement: string;
  /** The texts as one TalkBack stop (eyebrow → title → meta, full sentences; leaveNowTextLabel). */
  textLabel: string;
  mode: LeaveNowAlertMode;
  snoozeMinutes: 5 | 10 | 15;
  canSnooze: boolean;
  onGuide: () => void;
  onSnooze: () => void;
  onMute: () => void;
  /** S10 live preview (E11): no mute button. */
  preview?: boolean;
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* S10 · SettingSwitch + RadioGroup                                    */
/* ------------------------------------------------------------------ */

export interface SettingSwitchProps {
  title: string; // „Wysoki kontrast”
  description?: string;
  value: boolean;
  /** Whole row is the touch target and one TalkBack stop (role switch). */
  onValueChange: (value: boolean) => void;
  testID?: string;
}

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export interface RadioGroupProps<T extends string> {
  groupLabel: string;
  options: readonly RadioOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/* ------------------------------------------------------------------ */
/* C08 · SavedPlaceItem                                                 */
/* ------------------------------------------------------------------ */

export type SavedPlaceVariant = "tent" | "row";

export interface SavedPlaceItemProps {
  id: string;
  /** tent = laminate pass at the top of S07; row = list row. */
  variant: SavedPlaceVariant;
  label: string; // „Namiot”
  /** Opis: the place type for now – SavedPlace has no description field. */
  description: string; // „Punkt zbiórki”
  icon: IconName;
  distance: string | null; // „240 m”; null = no GPS fix yet
  walk: string | null; // „3 min”
  savedAt: string; // „Pt 13:20”
  accessibilityLabel: string;
  /** Write in flight – dimmed, menu and actions are blocked. */
  pending: boolean;
  onPress: (id: string) => void; // row: whole row opens guidance (07b)
  onGuide: (id: string) => void; // tent: „Prowadź” button
  onMore: (id: string) => void; // menu: rename / delete
  onRename: (id: string) => void; // TalkBack action
  onDelete: (id: string) => void; // TalkBack action (asks first)
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* C06 · CompassArrow                                                   */
/* ------------------------------------------------------------------ */

/** locating: no GPS fix yet; noFix: none within POSITION_WAIT_MS (07b, S07 „Brak sygnału GPS”). */
export type CompassState = "guiding" | "near" | "calibrating" | "noHeading" | "locating" | "noFix";

export interface CompassArrowProps {
  state: CompassState;
  /** Arrow angle already relative to the top of the phone (bearing − heading), 0–360° clockwise. */
  bearingDeg: number;
  /** Where the top of the phone points, 0–359° clockwise from north; null = no compass reading. The dial turns by −heading. */
  headingDeg: number | null;
  distance: string; // „240 m”
  walk: string | null; // „3 min”
  accuracy: string; // „±8 m”
  targetName: string;
  /** bodyM under the meta line; absent or empty = hidden (tent until SavedPlace has a description). */
  description?: string;
  /** Throttled label (C06: every 10 s or on a > 30° turn), polite live region. */
  accessibilityLabel: string;
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* S05 · ConcertPass, DistanceGauge, CheckInRange                       */
/* ------------------------------------------------------------------ */

/** Big pass of the concert card (NowPass look on PassFrame, one TalkBack stop). */
export interface ConcertPassProps {
  band: string; // „S1 · Scena Główna · teraz”
  artist: string;
  when: string; // „Pt 2.07 · 20:15–21:30”
  /** 0–1 while the concert is on; null otherwise (no bar). */
  progress: number | null;
  remaining: string | null; // „Zostało 68 min”
  duration: string | null; // „90 min” before the concert
  serial: string; // „Nº 0702-S2-03”
  accessibilityLabel: string;
  testID?: string;
}

export type DistanceGaugeState = "inRange" | "tooFar" | "locating" | "noPermission";

export interface DistanceGaugeProps {
  state: DistanceGaugeState;
  /** Arrow angle relative to the top of the phone (or north without a compass); null = no arrow. */
  bearingDeg: number | null;
  distance: string; // „30 m”, „–” without GPS
  walk: string | null; // „6 min pieszo”
  /** Throttled label, polite live region. */
  accessibilityLabel: string;
  onGuide: () => void;
  onRetry: () => void;
  onOpenSettings: () => void;
  testID?: string;
}

export interface CheckInRangeProps {
  title: string; // „Podejdź bliżej · check-in od 50 m”
  /** Width of the check-in zone on the bar, 0–1. */
  zone: number;
  /** Position of the „Ty” marker, 0–1 (clamped to the end). */
  progress: number;
  stageLabel: string; // „Scena · 50 m”
  youLabel: string; // „Ty · 450 m”
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* ConfirmDialog                                                        */
/* ------------------------------------------------------------------ */

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  body: string;
  /** Safe choice – gets the default TalkBack focus („Zostaw”). */
  cancelLabel: string;
  confirmLabel: string; // destructive
  /** C09 destructive: TalkBack label verb + object („Usuń Parking P2”); default confirmLabel. */
  confirmAccessibilityLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/* ------------------------------------------------------------------ */
/* S01 · TextField                                                      */
/* ------------------------------------------------------------------ */

export interface TextFieldProps {
  label: string; // „Login”
  value: string;
  onChangeText: (value: string) => void;
  /** Error frame 2.5 dp + this text under the field, also read by TalkBack. */
  error?: string;
  /** Error frame without text (S01: both fields on wrong credentials). */
  invalid?: boolean;
  /** Read by TalkBack only, when the screen shows the error elsewhere (S01: unmet password hints). `error` wins. */
  accessibilityError?: string;
  /** Password: hidden text + eye / eyeOff IconButton. */
  secure?: boolean;
  autoComplete: "username" | "current-password" | "new-password" | "off";
  textContentType: "username" | "password" | "newPassword" | "none";
  returnKeyType?: "next" | "done" | "go";
  onSubmitEditing?: () => void;
  /** Characters allowed (place name: MAX_PLACE_LABEL_LENGTH). */
  maxLength?: number;
  /** Select the whole text on focus, so typing replaces it (rename). */
  selectTextOnFocus?: boolean;
  editable: boolean;
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* PassFrame – laminate pass shell (C01 NowPass, C08 tent, S01)          */
/* ------------------------------------------------------------------ */

/** Band colour of the pass: ink (default) or success (S02 / E02c „5/5 zbiorów”). */
export type PassBandTone = "ink" | "success";

export interface PassFrameProps {
  band: string; // „All access”
  bandTrailing?: string; // „2–4.07.2027”
  /** Band label font: condensed (S01 „ALL ACCESS”) or mono (tent, default). Trailing label is always mono. */
  bandLook?: "condensed" | "mono";
  /** Ink band with laminate text (default) or success band with dark text (E02c). */
  bandTone?: PassBandTone;
  /** Icon before the band label, in the band text colour (E02c: ✓). */
  bandIcon?: IconName;
  /** One TalkBack stop for the whole pass when set (S01); otherwise children are read. */
  accessibilityLabel?: string;
  children: ReactNode;
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* Badges (C07, S09)                                                    */
/* ------------------------------------------------------------------ */

export type BadgeState = "earned" | "inProgress" | "locked";

export interface BadgeItemProps {
  name: string; // „Przygotowany” – may hold a soft hyphen (U+00AD)
  state: BadgeState;
  detail: string; // „Pt 19:58” / „2/3 sceny” / „Check-in po 1:00”
  /** Not drawn (E09 has no bar) – kept for the TalkBack label. */
  progress?: { done: number; total: number };
  /** Earned during the last load – „NOWE” tag (earned only). */
  isNew: boolean;
  /** C07 draws an icon but has no prop for it. */
  icon: IconName;
  /** Built by the mapper, like SavedPlaceItem: „Pierwszy check-in, zdobyta, piątek 19:58”. */
  accessibilityLabel: string;
  testID?: string;
}

export interface CheckInRowProps {
  title: string; // „Wilga i Fale”
  meta: string; // „S1 Główna · Pt 20:22”
  /** „0702-S1-03” – drawn as „Nº 0702-S1-03”; absent = hidden. */
  serial?: string;
  accessibilityLabel: string;
  testID?: string;
}

/* ------------------------------------------------------------------ */
/* C13 · DatasetRow (S02)                                               */
/* ------------------------------------------------------------------ */

export type DatasetRowState = "missing" | "stale" | "waiting" | "downloading" | "done" | "failed";

export interface DatasetRowProps {
  name: string; // „Odjazdy”
  /** „pobrano 28.06, 19:12”; empty = no meta line. */
  meta: string;
  state: DatasetRowState;
  icon: IconName;
  /** The whole row is one TalkBack stop: „Odjazdy, rozkład 2–4.07, czeka”. */
  accessibilityLabel: string;
  testID?: string;
}
