import { useCallback, useMemo } from "react";
import { FlatList, type LayoutChangeEvent, type ListRenderItem, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PlaceMenuSheet } from "@/components/PlaceMenuSheet";
import { PlanNoteRow } from "@/components/PlanNoteRow";
import { SavedPlaceItem } from "@/components/SavedPlaceItem";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenState, type ScreenStateKind } from "@/components/ScreenState";
import { SectionHeader } from "@/components/SectionHeader";
import { uniformRows } from "@/hooks/fixedRowLayout";
import { tentStatusOf } from "@/hooks/screenStatus";
import type { TentRow } from "@/hooks/tentRows";
import { useFixedRowLayout } from "@/hooks/useFixedRowLayout";
import { type TentScreen as TentScreenData, useTentScreen } from "@/hooks/useTentScreen";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { size, spacing, textStyle } from "@/theme/theme";

const t = strings.tent;

/** contentContainerStyle padding – the list offsets start below it. */
const LIST_PADDING = spacing.screen;

const keyOf = (row: TentRow): string => row.key;

/** L-Listy: hairline divider between rows (ItemSeparatorComponent) and after the last one. */
function PlaceSeparator() {
  const { theme } = useTheme();
  return <View style={{ backgroundColor: theme.colors.divider, height: theme.borderWidth.hairline }} />;
}

const permissionDenied = (error: TentScreenData["lastError"]): boolean =>
  error?.kind === "noLocation" && error.permissionDenied;

/** Whole-screen state only when there is no list to show (X-Stan). */
function stateFor(screen: TentScreenData): ScreenStateKind | null {
  const error = screen.lastError;
  const status = tentStatusOf({
    loadStatus: screen.loadStatus,
    placeCount: screen.count,
    noLocation: error?.kind === "noLocation",
  });
  if (status === "ready") return null;
  if (status === "loading") return { kind: "loading" };
  if (status === "noLocation") {
    return {
      kind: "message",
      empty: {
        kind: "loadError",
        eyebrow: t.noLocation.eyebrow,
        title: t.noLocation.title,
        body: permissionDenied(error) ? t.noLocation.bodyPermission : t.noLocation.body,
        primary: permissionDenied(error)
          ? { label: t.noLocation.openSettings, onPress: screen.openSettings, prominent: true }
          : { label: t.noLocation.retry, onPress: screen.savePosition, prominent: true },
      },
    };
  }
  if (status === "loadError") {
    return {
      kind: "message",
      empty: {
        kind: "loadError",
        eyebrow: strings.screen.loadErrorEyebrow,
        title: t.loadError.title,
        body: t.loadError.body,
        primary: { label: t.noLocation.retry, onPress: screen.reload, prominent: true },
      },
    };
  }
  return {
    kind: "message",
    empty: {
      kind: "noPlaces",
      eyebrow: t.count(0),
      title: t.empty.title,
      body: t.empty.body,
      primary: {
        label: t.savePosition,
        onPress: screen.savePosition,
        prominent: true,
        icon: "pin",
        ...(screen.saving ? { disabledReason: t.locating } : null),
      },
    },
  };
}

interface TentHeaderProps {
  count: number;
  screen: TentScreenData;
  /** Header height for getItemLayout (useFixedRowLayout). */
  onLayout: (event: LayoutChangeEvent) => void;
}

/** S07 top: title, counter, inline note, the tent pass and „Inne miejsca” when there are rows. */
function TentHeader({ count, screen, onLayout }: TentHeaderProps) {
  const { theme, level } = useTheme();
  const { note, tent } = screen;
  return (
    <View onLayout={onLayout}>
      <View style={styles.header}>
        <ScreenHeader
          title={t.title}
          accessory={
            // E07a: the counter sits right of the title, right-aligned, may wrap.
            <Text allowFontScaling={false} style={[textStyle("eyebrow", level), styles.counter, { color: theme.colors.textSecondary }]}>
              {t.count(count)}
            </Text>
          }
        />
        {note ? (
          <PlanNoteRow
            label={note.label}
            accessibilityLabel={note.accessibilityLabel}
            tone="error"
            {...(note.action ? { action: note.action } : null)}
            onDismiss={screen.clearError}
          />
        ) : null}
        {tent ? (
          <SavedPlaceItem
            {...tent}
            onPress={screen.openPlace}
            onGuide={screen.openPlace}
            onMore={screen.openMenu}
            onRename={screen.openRename}
            onDelete={screen.askDelete}
          />
        ) : null}
      </View>
      {screen.rows.length > 0 ? (
        <>
          {/* E07a: label without a rule; the hairline above the first row. */}
          <SectionHeader label={t.otherPlaces} rule={false} />
          <PlaceSeparator />
        </>
      ) : null}
    </View>
  );
}

/** S07 · Namiot – saved places with the tent pass, guidance works offline. */
export default function TentScreen() {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const screen = useTentScreen();
  const { openPlace, openMenu, openRename, askDelete } = screen;

  const renderItem = useCallback<ListRenderItem<TentRow>>(
    ({ item }) => (
      <SavedPlaceItem {...item.item} onPress={openPlace} onGuide={openPlace} onMore={openMenu} onRename={openRename} onDelete={askDelete} />
    ),
    [openPlace, openMenu, openRename, askDelete],
  );

  // L-Listy: 100 % text → row 72 + separator (hairline) per row; 150 / 200 % measured.
  const hairline = theme.borderWidth.hairline;
  const rowAt = useMemo(() => uniformRows(size.listRowMin, hairline), [hairline]);
  const { onHeaderLayout, getItemLayout } = useFixedRowLayout<TentRow>(rowAt, LIST_PADDING);

  const state = stateFor(screen);

  // Level 2: the save button and GPS line scroll with the list (ListFooterComponent);
  // a sticky footer would take too much of the screen at 200 %. 100 % and 150 %: sticky.
  const footerInList = level === 2;
  const footer = (
    <View style={footerInList ? styles.footerInList : styles.footer}>
      <Button
        label={t.savePosition}
        variant="primary"
        surface="dark"
        icon="pin"
        disabled={screen.saving}
        {...(screen.saving ? { disabledReason: t.locating } : null)}
        width="fill"
        accessibilityHint={t.a11y.saveHint}
        onPress={screen.savePosition}
      />
      <Text allowFontScaling={false} style={[textStyle("statusMeta", level), { color: c.textSecondary }]}>
        {screen.gpsMeta}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.background }]} edges={["top"]}>
      {state ? (
        <ScreenState title={t.title} state={state} />
      ) : (
        <>
          <FlatList
            data={screen.rows}
            keyExtractor={keyOf}
            renderItem={renderItem}
            ItemSeparatorComponent={PlaceSeparator}
            getItemLayout={getItemLayout}
            ListHeaderComponent={<TentHeader count={screen.count} screen={screen} onLayout={onHeaderLayout} />}
            ListFooterComponent={
              <>
                {/* E07: a hairline closes the last row too. */}
                {screen.rows.length > 0 ? <PlaceSeparator /> : null}
                {footerInList ? footer : null}
              </>
            }
            contentContainerStyle={styles.list}
          />
          {footerInList ? null : footer}
        </>
      )}

      {screen.menu ? (
        <PlaceMenuSheet
          key={`${screen.menu.placeId}-${String(screen.menu.renaming)}`}
          visible
          label={screen.menu.label}
          startRenaming={screen.menu.renaming}
          onRename={screen.rename}
          onDelete={screen.deleteFromMenu}
          onClose={screen.closeMenu}
        />
      ) : null}
      <ConfirmDialog
        visible={screen.confirm !== null}
        title={t.confirm.title(screen.confirm?.label ?? "")}
        body={t.confirm.body}
        cancelLabel={t.confirm.keep}
        confirmLabel={t.confirm.delete}
        confirmAccessibilityLabel={t.a11y.deletePlace(screen.confirm?.label ?? "")}
        onCancel={screen.cancelDelete}
        onConfirm={screen.confirmDelete}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { gap: spacing.s4, paddingBottom: spacing.s2 },
  counter: { flexShrink: 1, maxWidth: "50%", textAlign: "right" },
  list: { padding: LIST_PADDING },
  footer: { paddingHorizontal: spacing.screen, paddingVertical: spacing.s3, gap: spacing.s2 },
  /** Inside the list: the list padding gives the sides and the bottom. */
  footerInList: { paddingTop: spacing.s4, gap: spacing.s2 },
});
