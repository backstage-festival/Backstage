import { Link, router } from "expo-router";
import { memo, useCallback, useMemo, useState } from "react";
import {
  FlatList,
  type ListRenderItem,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { EmptyState } from "@/components/EmptyState";
import { FocusRing } from "@/components/FocusRing";
import { LeaveNowAlert } from "@/components/LeaveNowAlert";
import type { NowPassData } from "@/components/mappers";
import { NowPass } from "@/components/NowPass";
import { PerformanceCard } from "@/components/PerformanceCard";
import { PlanNoteRow } from "@/components/PlanNoteRow";
import { PlayedRow } from "@/components/PlayedRow";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenState, type ScreenStateKind } from "@/components/ScreenState";
import { SectionHeader } from "@/components/SectionHeader";
import { SegmentedControl } from "@/components/SegmentedControl";
import { fromLayouts } from "@/hooks/fixedRowLayout";
import { type PlanFilters, type PlanNote, type PlanRow, type PlanScope, planRowHeight, rowLayouts } from "@/hooks/planRows";
import { useFixedRowLayout } from "@/hooks/useFixedRowLayout";
import { useFocusRing } from "@/hooks/useFocusRing";
import { useScrollTopOnLevelChange } from "@/hooks/useScrollTopOnLevelChange";
import type { LeaveNowAlertData } from "@/hooks/useLeaveNowAlert";
import { type PlanScreen as PlanScreenData, usePlanScreen } from "@/hooks/usePlanScreen";
import { failNextWrite, getMockPosition, type MockPositionTarget, setMockPosition } from "@/mocks/mockStoreDeps";
import { settingsStore } from "@/store";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { hitSlopFor, size, spacing, textStyle } from "@/theme/theme";
import type { SegmentedOption, StageId } from "@/types/components";

const INITIAL_FILTERS: PlanFilters = { day: null, scope: "all", stages: [] };

const SCOPE_OPTIONS: readonly SegmentedOption<PlanScope>[] = [
  { value: "all", label: strings.planScreen.scopeAll },
  { value: "mine", label: strings.planScreen.scopeMine },
];

/** contentContainerStyle paddingTop – the list offsets start below it. */
const LIST_PADDING_TOP = spacing.screen;

const keyOf = (row: PlanRow): string => row.key;

const goToMap = (): void => {
  router.navigate("/map");
};
const goToPrepare = (): void => {
  router.push("/prepare");
};
// TODO(#34): snooze needs alert scheduling.
const notYet = (): void => undefined;
// C02 „Wycisz” = S10 „Alerty Wyjdź teraz: wyciszone” (optimistic, the alert turns into the muted line).
const muteAlerts = (): void => {
  void settingsStore.getState().update("leaveNowAlerts", "muted");
};

/* ------------------------------------------------------------------ */
/* Header above the list (S04 1–10)                                     */
/* ------------------------------------------------------------------ */

interface PlanHeaderProps {
  eyebrow: string;
  alert: LeaveNowAlertData | null;
  dayOptions: PlanScreenData["dayOptions"];
  day: string | null;
  scope: PlanScope;
  stageOptions: PlanScreenData["stageOptions"];
  stages: readonly StageId[];
  nowHeader: string;
  nowPass: NowPassData | null;
  onDay: (value: readonly string[]) => void;
  onScope: (value: readonly PlanScope[]) => void;
  onStages: (value: readonly StageId[]) => void;
  onOpen: (id: string) => void;
}

const PlanHeader = memo(function PlanHeader(props: PlanHeaderProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const dayValue = useMemo(() => (props.day === null ? [] : [props.day]), [props.day]);
  const scopeValue = useMemo(() => [props.scope], [props.scope]);

  return (
    <View style={styles.header}>
      <ScreenHeader
        title={strings.planScreen.title}
        compact={props.alert !== null}
        accessory={
          <Text allowFontScaling={false} style={[textStyle("eyebrow", level), { color: c.textSecondary }]}>
            {props.eyebrow}
          </Text>
        }
      />
      {props.alert ? (
        <LeaveNowAlert {...props.alert} onGuide={goToMap} onSnooze={notYet} onMute={muteAlerts} />
      ) : null}
      <SegmentedControl
        groupLabel={strings.planScreen.dayGroup}
        options={props.dayOptions}
        mode="single"
        value={dayValue}
        look="dayTabs"
        onChange={props.onDay}
      />
      <View style={[styles.filters, level > 0 ? styles.filtersWide : null]}>
        <SegmentedControl
          groupLabel={strings.planScreen.scopeGroup}
          options={SCOPE_OPTIONS}
          mode="single"
          value={scopeValue}
          look="chips"
          onChange={props.onScope}
        />
        <SegmentedControl
          groupLabel={strings.planScreen.stageGroup}
          options={props.stageOptions}
          mode="multi"
          value={props.stages}
          look="stageToggles"
          onChange={props.onStages}
        />
      </View>
      {props.nowPass ? (
        <View>
          <SectionHeader label={props.nowHeader} />
          <NowPass {...props.nowPass} onPress={props.onOpen} />
        </View>
      ) : null}
    </View>
  );
});

/* ------------------------------------------------------------------ */
/* Rows                                                                 */
/* ------------------------------------------------------------------ */

const NoteItem = memo(function NoteItem({
  note,
  onAddAnyway,
  onDismiss,
}: {
  note: PlanNote;
  onAddAnyway: (concertId: string) => void;
  onDismiss: () => void;
}) {
  const { concertId } = note;
  const action = useMemo(
    () =>
      note.allowConflict && concertId !== null
        ? {
            label: strings.planScreen.note.addAnyway,
            hint: strings.planScreen.a11y.addAnywayHint,
            onPress: () => onAddAnyway(concertId),
          }
        : undefined,
    [note.allowConflict, concertId, onAddAnyway],
  );
  return (
    <PlanNoteRow
      label={note.label}
      accessibilityLabel={note.accessibilityLabel}
      tone={note.tone}
      {...(action ? { action } : null)}
      onDismiss={onDismiss}
    />
  );
});

function PlanEmpty({ plan, onShowAll }: { plan: PlanScreenData; onShowAll: () => void }) {
  const { theme, level } = useTheme();
  if (plan.empty === "noPlan") {
    return (
      <View style={styles.empty}>
        <EmptyState
          kind="noPlan"
          eyebrow={strings.planScreen.empty.noPlanEyebrow(plan.day === null ? "" : (plan.dayOptions.find((d) => d.value === plan.day)?.label ?? ""))}
          title={strings.planScreen.empty.noPlanTitle}
          body={strings.planScreen.empty.noPlanBody}
          primary={{ label: strings.planScreen.empty.showAll(plan.dayCount), onPress: onShowAll }}
        />
      </View>
    );
  }
  if (plan.empty === "noConcerts") {
    return (
      <Text allowFontScaling={false} style={[textStyle("bodyM", level), styles.empty, { color: theme.colors.textSecondary }]}>
        {strings.planScreen.noStageConcerts}
      </Text>
    );
  }
  return null;
}

/** TEMP: entry points kept until their screens get real ones (Marceli, H05). */
function TempLinks() {
  const { theme, level } = useTheme();
  const linkText = [textStyle("label", level), { color: theme.colors.textSecondary }];
  return (
    <View style={styles.links}>
      <Link href="/prepare">
        <Text allowFontScaling={false} style={linkText}>
          {strings.planScreen.prepare}
        </Text>
      </Link>
      <Link href="/badges">
        <Text allowFontScaling={false} style={linkText}>
          {strings.planScreen.badges}
        </Text>
      </Link>
      <Link href="/settings/accessibility">
        <Text allowFontScaling={false} style={linkText}>
          {strings.planScreen.accessibility}
        </Text>
      </Link>
      <Link href="/login">
        <Text allowFontScaling={false} style={linkText}>
          {strings.planScreen.login}
        </Text>
      </Link>
      {__DEV__ ? <DevPositionSwitch style={linkText} /> : null}
      {__DEV__ ? <DevFailNextWrite style={linkText} /> : null}
    </View>
  );
}

/**
 * TEMP (#32): stage the dev switch puts the mock phone next to (S05 check-in demo).
 * S2, not S1: in mockData the gate is ~19 m from S1, so S1 is in check-in range at the gate anyway.
 */
const DEV_STAGE_ID = "s2";
const DEV_STAGE_NUMBER = 2;

/** TEMP (#32): next mock GPS target in the dev cycle gate → S2 → no GPS → gate. */
function nextDevPosition(current: MockPositionTarget): MockPositionTarget {
  if (current === "gate") return { stageId: DEV_STAGE_ID };
  if (current === "none") return "gate";
  return "none";
}

function devPositionLabel(target: MockPositionTarget): string {
  if (target === "gate") return strings.planScreen.devPositionGate;
  if (target === "none") return strings.planScreen.devPositionNone;
  return strings.planScreen.devPositionStage(DEV_STAGE_NUMBER);
}

/** TEMP (#32), dev builds only: moves the mock GPS gate → S2 → no GPS (07b wait / „Brak sygnału GPS”). */
function DevPositionSwitch({ style }: { style: StyleProp<TextStyle> }) {
  const { level } = useTheme();
  const [target, setTarget] = useState<MockPositionTarget>(getMockPosition);
  const toggle = useCallback(() => {
    const next = nextDevPosition(getMockPosition());
    setMockPosition(next);
    setTarget(next);
  }, []);
  const where = devPositionLabel(target);
  const focus = useFocusRing();
  return (
    <Pressable
      onPress={toggle}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      accessibilityRole="button"
      accessibilityHint={strings.planScreen.devPositionHint}
      hitSlop={hitSlopFor(size.touchMin, Number(textStyle("label", level).lineHeight))}
    >
      <Text allowFontScaling={false} style={style}>
        {strings.planScreen.devPosition(where)}
      </Text>
      <FocusRing visible={focus.focused} />
    </Pressable>
  );
}

/**
 * TEMP (#32), dev builds only: the next mocked write (check-in, „Dodaj do
 * planu”, …) fails once – shows the optimistic rollback on a phone.
 */
function DevFailNextWrite({ style }: { style: StyleProp<TextStyle> }) {
  const { level } = useTheme();
  const focus = useFocusRing();
  return (
    <Pressable
      onPress={failNextWrite}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      accessibilityRole="button"
      accessibilityHint={strings.planScreen.devFailNextWriteHint}
      hitSlop={hitSlopFor(size.touchMin, Number(textStyle("label", level).lineHeight))}
    >
      <Text allowFontScaling={false} style={style}>
        {strings.planScreen.devFailNextWrite}
      </Text>
      <FocusRing visible={focus.focused} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Screen                                                               */
/* ------------------------------------------------------------------ */

/** X-Stan for S04 without a line-up on screen: skeleton, read error („Ponów”) or no line-up („Przygotuj się”). */
function planStateFor(plan: PlanScreenData): ScreenStateKind {
  const e = strings.planScreen.empty;
  switch (plan.status) {
    case "loadError":
      return {
        kind: "message",
        empty: {
          kind: "loadError",
          eyebrow: strings.screen.loadErrorEyebrow,
          title: e.loadErrorTitle,
          body: e.loadErrorBody,
          primary: { label: e.retry, onPress: plan.reload, prominent: true },
        },
      };
    case "noLineup":
      return {
        kind: "message",
        empty: {
          kind: "noData",
          eyebrow: e.noLineupEyebrow,
          title: e.noLineupTitle,
          body: e.noLineupBody,
          primary: { label: strings.planScreen.prepare, onPress: goToPrepare },
        },
      };
    case "loading":
    case "ready":
      return { kind: "loading" };
  }
}

/** S04 · Plan – line-up of the day with „Mój plan”, TERAZ pass and the leave-now slot. */
export default function PlanScreen() {
  const { theme } = useTheme();
  const [filters, setFilters] = useState<PlanFilters>(INITIAL_FILTERS);
  const [playedExpanded, setPlayedExpanded] = useState(false);
  const plan = usePlanScreen(filters, playedExpanded);
  const { togglePlan, openConcert, addAnyway, dismissNote } = plan;

  const onDay = useCallback((value: readonly string[]) => {
    setFilters((current) => ({ ...current, day: value[0] ?? null }));
  }, []);
  const onScope = useCallback((value: readonly PlanScope[]) => {
    setFilters((current) => ({ ...current, scope: value[0] ?? "all" }));
  }, []);
  const onStages = useCallback((value: readonly StageId[]) => {
    setFilters((current) => ({ ...current, stages: value }));
  }, []);
  const showAll = useCallback(() => {
    setFilters((current) => ({ ...current, scope: "all", stages: [] }));
  }, []);
  const togglePlayed = useCallback(() => setPlayedExpanded((value) => !value), []);

  const renderItem = useCallback<ListRenderItem<PlanRow>>(
    ({ item }) => {
      switch (item.type) {
        case "header":
          return <SectionHeader label={item.label} />;
        case "perf":
          return <PerformanceCard {...item.card} onPress={openConcert} onTogglePlan={togglePlan} />;
        case "played":
          return <PlayedRow count={item.count} expanded={item.expanded} onPress={togglePlayed} />;
        case "note":
          return <NoteItem note={item.note} onAddAnyway={addAnyway} onDismiss={dismissNote} />;
      }
    },
    [openConcert, togglePlan, togglePlayed, addAnyway, dismissNote],
  );

  // L-Listy: fixed heights at 100 % text only; at 150 / 200 % rows wrap.
  const rowAt = useMemo(() => fromLayouts(rowLayouts(plan.rows, planRowHeight)), [plan.rows]);
  const { onHeaderLayout, getItemLayout } = useFixedRowLayout<PlanRow>(rowAt, LIST_PADDING_TOP);
  // Text level changed (S10) → back to the top. The TERAZ pass is in the list header, so it is there too.
  const listRef = useScrollTopOnLevelChange<FlatList<PlanRow>>();

  const background = { backgroundColor: theme.colors.background };

  if (plan.status !== "ready") {
    return (
      <SafeAreaView edges={["top"]} style={[styles.screen, background]}>
        <ScreenState
          title={strings.planScreen.title}
          state={planStateFor(plan)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.screen, background]}>
      <FlatList
        ref={listRef}
        data={plan.rows}
        keyExtractor={keyOf}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        initialNumToRender={10}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View onLayout={onHeaderLayout}>
            <PlanHeader
              eyebrow={plan.eyebrow}
              alert={plan.alert}
              dayOptions={plan.dayOptions}
              day={plan.day}
              scope={filters.scope}
              stageOptions={plan.stageOptions}
              stages={filters.stages}
              nowHeader={plan.nowHeader}
              nowPass={plan.nowPass}
              onDay={onDay}
              onScope={onScope}
              onStages={onStages}
              onOpen={openConcert}
            />
          </View>
        }
        ListEmptyComponent={<PlanEmpty plan={plan} onShowAll={showAll} />}
        ListFooterComponent={<TempLinks />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: LIST_PADDING_TOP, paddingBottom: spacing.section },
  header: { gap: spacing.s4 },
  filters: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.s2 },
  filtersWide: { flexDirection: "column", alignItems: "stretch" },
  empty: { paddingTop: spacing.section },
  links: { gap: spacing.s3, alignItems: "flex-start", paddingTop: spacing.section },
});
