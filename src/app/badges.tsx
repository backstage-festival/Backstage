import { router } from "expo-router";
import { memo, useCallback, useMemo } from "react";
import { FlatList, type LayoutChangeEvent, type ListRenderItem, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { A11Y_GROUP } from "@/components/a11yGroup";
import { BadgeItem } from "@/components/BadgeItem";
import { Button } from "@/components/Button";
import { CHECK_IN_ROW_HEIGHT, CheckInRow } from "@/components/CheckInRow";
import { ConnectionBar } from "@/components/ConnectionBar";
import { ScreenState, type ScreenStateKind } from "@/components/ScreenState";
import { SectionHeader } from "@/components/SectionHeader";
import { CHECK_IN_RADIUS_METERS } from "@/domain/utils/geofence";
import type { BadgeItemData, BadgesHeader, CheckInRowData } from "@/hooks/badgeRows";
import { uniformRows } from "@/hooks/fixedRowLayout";
import { type BadgesScreen as BadgesScreenData, useBadgesScreen } from "@/hooks/useBadgesScreen";
import { useConnectionBar } from "@/hooks/useConnectionBar";
import { useFixedRowLayout } from "@/hooks/useFixedRowLayout";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing, textStyle } from "@/theme/theme";

const t = strings.badgesScreen;

/** S09: 8 between tiles; C07: 3 columns, 2 when the text is enlarged. */
const GRID_GAP = spacing.s2;
/** contentContainerStyle padding – the list offsets start below it. */
const LIST_PADDING = spacing.screen;
/** L-Listy / CheckInRow: 72 at 100 % text, the hairline is inside the row (no separator). */
const CHECK_IN_ROWS = uniformRows(CHECK_IN_ROW_HEIGHT);

const goBack = (): void => router.back();
const keyOf = (row: CheckInRowData): string => row.key;

/** „← Plan” – as on S10 (link button with an arrow), back to the Plan. */
function BackButton() {
  return (
    <Button
      label={t.back}
      variant="link"
      surface="dark"
      icon="arrowLeft"
      disabled={false}
      width="hug"
      accessibilityHint={t.screenA11y.back}
      onPress={goBack}
    />
  );
}

/** „ODZNAKI” + „3 z 6 / Stocznia Sound” – one TalkBack heading (S09 2). */
const TitleRow = memo(function TitleRow({ header, eventName }: { header: BadgesHeader; eventName: string | null }) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  return (
    <View
      {...A11Y_GROUP}
      accessibilityRole="header"
      accessibilityLabel={header.accessibilityLabel}
      style={[styles.titleRow, level > 0 ? styles.titleStacked : null]}
    >
      <Text
        allowFontScaling={false}
        style={[textStyle("titleHero", level), level > 0 ? null : styles.titleFixed, { color: c.textPrimary }]}
      >
        {t.title}
      </Text>
      {/* 100 %: the counter takes what the title leaves and wraps (right-aligned) instead of being cut. */}
      <View style={level > 0 ? null : styles.counter}>
        <Text
          allowFontScaling={false}
          style={[textStyle("eyebrow", level), level > 0 ? null : styles.counterText, { color: c.textPrimary }]}
        >
          {header.counter}
        </Text>
        {eventName ? (
          <Text
            allowFontScaling={false}
            style={[textStyle("eyebrow", level), level > 0 ? null : styles.counterText, { color: c.textSecondary }]}
          >
            {eventName}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

/**
 * Tiles drawn row by row (alignItems stretch), so every tile in a row is as
 * tall as the tallest one. The last row is padded with empty cells to keep
 * the tile width.
 */
const BadgeGrid = memo(function BadgeGrid({ items }: { items: readonly BadgeItemData[] }) {
  const { level } = useTheme();
  const columns = level === 0 ? 3 : 2;
  const rows = useMemo(() => {
    const result: (BadgeItemData | null)[][] = [];
    for (let i = 0; i < items.length; i += columns) {
      const row: (BadgeItemData | null)[] = items.slice(i, i + columns);
      while (row.length < columns) row.push(null);
      result.push(row);
    }
    return result;
  }, [items, columns]);

  return (
    <View style={styles.grid}>
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.gridRow}>
          {row.map((item, column) => (
            <View key={item?.name ?? `empty-${column}`} style={styles.cell}>
              {item ? <BadgeItem {...item} /> : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
});

function ListHeader({ screen, onLayout }: { screen: BadgesScreenData; onLayout: (event: LayoutChangeEvent) => void }) {
  const { theme } = useTheme();
  return (
    <View onLayout={onLayout}>
      <BackButton />
      <View style={styles.title}>
        <TitleRow header={screen.header} eventName={screen.eventName} />
      </View>
      <BadgeGrid items={screen.items} />
      {screen.rows.length > 0 ? (
        <>
          <SectionHeader label={screen.rowsHeader} rule={false} />
          <View style={{ backgroundColor: theme.colors.divider, height: theme.borderWidth.hairline }} />
        </>
      ) : null}
    </View>
  );
}

function Definition() {
  const { theme, level } = useTheme();
  return (
    <Text allowFontScaling={false} style={[textStyle("bodyS", level), styles.definition, { color: theme.colors.textSecondary }]}>
      {t.definition(CHECK_IN_RADIUS_METERS)}
    </Text>
  );
}

function stateFor(screen: BadgesScreenData): ScreenStateKind | null {
  switch (screen.status) {
    case "ready":
      return null;
    case "loading":
      return { kind: "loading" };
    case "error":
      return {
        kind: "message",
        empty: {
          kind: "loadError",
          eyebrow: t.error.eyebrow,
          title: t.error.title,
          body: t.error.body,
          primary: { label: t.error.retry, onPress: screen.retry, prominent: true },
        },
      };
    case "empty":
      return {
        kind: "message",
        empty: {
          kind: "noBadges",
          eyebrow: t.empty.eyebrow(screen.header.counter),
          title: t.empty.title,
          body: t.empty.body,
          primary: { label: t.empty.prepare, onPress: screen.prepare },
        },
      };
  }
}

/** S09 · Odznaki – badge grid and concerts with a check-in. Read only. */
export default function BadgesScreen() {
  const { theme } = useTheme();
  const screen = useBadgesScreen();
  const bar = useConnectionBar();
  const state = stateFor(screen);

  const renderItem = useCallback<ListRenderItem<CheckInRowData>>(
    ({ item }) => (
      <CheckInRow
        title={item.title}
        meta={item.meta}
        {...(item.serial ? { serial: item.serial } : null)}
        accessibilityLabel={item.accessibilityLabel}
      />
    ),
    [],
  );
  const { onHeaderLayout, getItemLayout } = useFixedRowLayout<CheckInRowData>(CHECK_IN_ROWS, LIST_PADDING);

  return (
    <SafeAreaView edges={["top", "bottom"]} style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      {state === null ? (
        <FlatList
          style={styles.screen}
          data={screen.rows}
          keyExtractor={keyOf}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          contentContainerStyle={styles.content}
          ListHeaderComponent={<ListHeader screen={screen} onLayout={onHeaderLayout} />}
          ListFooterComponent={<Definition />}
        />
      ) : (
        <ScrollView style={styles.screen} contentContainerStyle={styles.stateContent}>
          <View style={styles.stateBack}>
            <BackButton />
          </View>
          <ScreenState title={t.title} state={state} />
        </ScrollView>
      )}
      <ConnectionBar {...bar} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: LIST_PADDING, paddingBottom: spacing.section },
  stateContent: { paddingBottom: spacing.section },
  stateBack: { paddingHorizontal: spacing.screen, paddingTop: spacing.screen },
  title: { marginTop: spacing.s3, marginBottom: spacing.s4 },
  titleRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.s2 },
  titleStacked: { flexDirection: "column", alignItems: "flex-start" },
  titleFixed: { flexShrink: 0 },
  counter: { flexShrink: 1, minWidth: 0, alignItems: "flex-end" },
  counterText: { textAlign: "right" },
  grid: { gap: GRID_GAP },
  gridRow: { flexDirection: "row", alignItems: "stretch", gap: GRID_GAP },
  cell: { flex: 1 },
  definition: { paddingTop: spacing.s4 },
});
