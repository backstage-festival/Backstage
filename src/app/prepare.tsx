import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { ConnectionBar } from "@/components/ConnectionBar";
import { DatasetRow } from "@/components/DatasetRow";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/IconButton";
import { PASS_CONTENT_LEFT, PassFrame } from "@/components/PassFrame";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenState, type ScreenStateKind } from "@/components/ScreenState";
import {
  BYTES_PER_MB,
  type OfflineNotice,
  type PrepareActionData,
  type PrepareBanner,
  type ProgressSummaryData,
  type ReadyCardData,
} from "@/hooks/prepareRows";
import { useConnectionBar } from "@/hooks/useConnectionBar";
import { type PrepareScreen as PrepareScreenData, usePrepareScreen } from "@/hooks/usePrepareScreen";
// TEMP until #32: dev panel switches.
import { failNextDownload, resetMockDataPack, setMockDownloadSpeed } from "@/mocks/mockDataPack";
import { setMockOnline } from "@/mocks/mockStoreDeps";
import { dataPackStore, useConnectionStore } from "@/store";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, size, spacing, textStyle } from "@/theme/theme";

const t = strings.prepare;

/** E02c: „Gotowe do pracy offline” on a pass with a success band. One TalkBack stop. */
function ReadyCard({ card }: { card: ReadyCardData }) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  return (
    <PassFrame
      band={card.band}
      bandTrailing={card.bandTrailing}
      bandTone="success"
      bandIcon="inPlan"
      accessibilityLabel={card.accessibilityLabel}
    >
      <View style={styles.cardBody}>
        <Text allowFontScaling={false} style={[textStyle("titleCompact", level), { color: c.textOnLaminate }]}>
          {card.title}
        </Text>
        <Text allowFontScaling={false} style={[textStyle("labelMeta", level), { color: c.textOnLaminateSecondary }]}>
          {card.meta}
        </Text>
      </View>
    </PassFrame>
  );
}

/** E10d banner: error frame, × and the title, then what happened. Announced when it appears. */
function ErrorBanner({ banner }: { banner: PrepareBanner }) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  return (
    <View
      accessible
      accessibilityLabel={banner.accessibilityLabel}
      accessibilityLiveRegion="polite"
      style={[styles.banner, { borderColor: c.error, borderWidth: theme.borderWidth.control }]}
    >
      <View style={styles.inline}>
        <Icon name="close" size={size.iconSmall} color={c.error} />
        <Text allowFontScaling={false} style={[textStyle("label", level), styles.shrink, { color: c.error }]}>
          {banner.title}
        </Text>
      </View>
      <Text allowFontScaling={false} style={[textStyle("bodyM", level), { color: c.textPrimary }]}>
        {banner.body}
      </Text>
    </View>
  );
}

/** S02 offline: „Brak zasięgu · Pobieranie niemożliwe”. */
function OfflineBlock({ notice }: { notice: OfflineNotice }) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  return (
    <View style={styles.offline}>
      <View style={styles.inline}>
        <Icon name="warning" size={size.iconSmall} color={c.error} />
        <Text allowFontScaling={false} style={[textStyle("alertMeta", level), styles.shrink, { color: c.error }]}>
          {notice.eyebrow}
        </Text>
      </View>
      <Text
        allowFontScaling={false}
        accessibilityRole="header"
        style={[textStyle("titleCompact", level), { color: c.textPrimary }]}
      >
        {notice.title}
      </Text>
      <Text allowFontScaling={false} style={[textStyle("bodyM", level), { color: c.textSecondary }]}>
        {notice.body}
      </Text>
    </View>
  );
}

/** ProgressSummary: eyebrow + MB over the list, one TalkBack stop. */
function ProgressSummary({ summary }: { summary: ProgressSummaryData }) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const style = [textStyle("sectionLabel", level), { color: c.textSecondary }];
  return (
    <View
      accessible
      accessibilityLabel={summary.accessibilityLabel}
      style={[
        styles.summary,
        level > 0 ? styles.summaryStacked : null,
        { borderBottomColor: c.divider, borderBottomWidth: theme.borderWidth.hairline },
      ]}
    >
      <Text allowFontScaling={false} style={style}>
        {summary.left}
      </Text>
      <Text allowFontScaling={false} style={style}>
        {summary.right}
      </Text>
    </View>
  );
}

/** The one button and the mono line under it (read as the button's hint, not twice). */
function Action({ action, onPress }: { action: PrepareActionData; onPress: () => void }) {
  const { theme, level } = useTheme();
  const disabled = action.disabledReason !== undefined;
  return (
    <View style={styles.action}>
      <Button
        label={action.label}
        variant={action.variant}
        surface="dark"
        icon={action.icon}
        disabled={disabled}
        disabledReason={action.disabledReason}
        width="fill"
        accessibilityHint={action.caption ?? undefined}
        onPress={onPress}
      />
      {action.caption ? (
        <Text
          allowFontScaling={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[textStyle("labelMeta", level), { color: theme.colors.textSecondary }]}
        >
          {action.caption}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* TEMP until #32: dev panel to test the download on a phone (__DEV__)  */
/* ------------------------------------------------------------------ */

const DEV_SLOW_BYTES_PER_S = 0.3 * BYTES_PER_MB;
const DEV_FAST_BYTES_PER_S = 2 * BYTES_PER_MB;

function DevButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.devButton,
        {
          borderColor: c.border,
          borderWidth: theme.borderWidth.control,
          backgroundColor: pressed ? c.surfaceRaised : "transparent",
        },
      ]}
    >
      <Text allowFontScaling={false} style={[textStyle("label", level), { color: c.textPrimary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Mock switches: drop at the map (E10d), speed, network, reset to E02a. Plain Pressables, not Button. */
function DevPanel({ reload }: { reload: () => void }) {
  const { theme, level } = useTheme();
  const d = strings.dev;
  const online = useConnectionStore((state) => state.online);
  const [fast, setFast] = useState(false);

  const toggleSpeed = () => {
    setMockDownloadSpeed(fast ? DEV_SLOW_BYTES_PER_S : DEV_FAST_BYTES_PER_S);
    setFast(!fast);
  };
  const resetMock = () => {
    resetMockDataPack();
    dataPackStore.getState().reset();
    setFast(false);
    reload();
  };
  const isOnline = online !== false;

  return (
    <View style={styles.dev}>
      <Text allowFontScaling={false} style={[textStyle("sectionLabel", level), { color: theme.colors.textSecondary }]}>
        {d.title}
      </Text>
      <View style={styles.devButtons}>
        <DevButton label={d.failAtMap} accessibilityLabel={d.a11y.failAtMap} onPress={() => failNextDownload("map")} />
        {/* The button sets the other speed: label = what a tap does. */}
        <DevButton label={fast ? d.slow : d.fast} accessibilityLabel={d.a11y.speed(!fast)} onPress={toggleSpeed} />
        <DevButton
          label={isOnline ? d.goOffline : d.goOnline}
          accessibilityLabel={d.a11y.network(isOnline)}
          onPress={() => setMockOnline(!isOnline)}
        />
        <DevButton label={d.resetMock} accessibilityLabel={d.a11y.resetMock} onPress={resetMock} />
      </View>
    </View>
  );
}

function stateFor(screen: PrepareScreenData): ScreenStateKind {
  if (!screen.loadFailed) return { kind: "loading" };
  return {
    kind: "message",
    empty: {
      kind: "loadError",
      eyebrow: t.loadFailed.eyebrow,
      title: t.loadFailed.title,
      body: t.loadFailed.body,
      primary: { label: t.loadFailed.retry, onPress: screen.reload, prominent: true },
    },
  };
}

/**
 * S02 · Przygotuj się (modal). Everything scrolls, so 200 % text fits.
 * TalkBack order = S02: close, title, body, card / banner, summary, 5 rows, button.
 */
export default function PrepareScreen() {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const screen = usePrepareScreen();
  const bar = useConnectionBar();
  // E02b: the bar under the modal content, outside the scroll; last TalkBack stop (S02 11).
  // No live region here – the modal announces on its own (usePrepareAnnouncements).
  const connectionBar = <ConnectionBar {...bar} announce={false} />;

  const close = (
    <View style={styles.header}>
      <IconButton
        icon="close"
        bare
        surface="dark"
        disabled={false}
        accessibilityLabel={screen.downloading ? t.closeWhileDownloading : t.close}
        onPress={screen.close}
      />
    </View>
  );

  if (screen.variant === "loading") {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: c.surface }]} edges={["top", "bottom"]}>
        {close}
        <View style={styles.screen}>
          <ScreenState title={t.title} state={stateFor(screen)} />
        </View>
        {connectionBar}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.surface }]} edges={["top", "bottom"]}>
      {close}
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader title={t.title} />
        {screen.body ? (
          <Text allowFontScaling={false} style={[textStyle("bodyM", level), styles.body, { color: c.textSecondary }]}>
            {screen.body}
          </Text>
        ) : null}

        {screen.offline ? (
          <View style={styles.section}>
            <OfflineBlock notice={screen.offline} />
          </View>
        ) : (
          <>
            {screen.ready ? (
              <View style={styles.section}>
                <ReadyCard card={screen.ready} />
              </View>
            ) : null}
            {screen.banner ? (
              <View style={styles.section}>
                <ErrorBanner banner={screen.banner} />
              </View>
            ) : null}
            <View style={styles.section}>
              <ProgressSummary summary={screen.summary} />
              {/* 5 rows – a plain map, no nested FlatList inside the ScrollView. */}
              {screen.rows.map(({ key, ...row }) => (
                <DatasetRow key={key} testID={`dataset-${key}`} {...row} />
              ))}
            </View>
          </>
        )}

        <View style={styles.spacer} />
        {screen.action ? <Action action={screen.action} onPress={screen.onAction} /> : null}
        {__DEV__ ? <DevPanel reload={screen.reload} /> : null}
      </ScrollView>
      {connectionBar}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: spacing.s1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.screen, paddingBottom: spacing.s4 },
  body: { marginTop: spacing.s2 },
  section: { marginTop: spacing.section },
  spacer: { flexGrow: 1, minHeight: spacing.section },
  action: { gap: spacing.s2 },
  summary: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.s2,
    paddingBottom: spacing.s2,
  },
  summaryStacked: { flexDirection: "column" },
  cardBody: {
    paddingLeft: PASS_CONTENT_LEFT,
    paddingRight: spacing.s4,
    paddingTop: spacing.s4,
    paddingBottom: spacing.s3,
    gap: spacing.s3,
  },
  banner: { borderRadius: radius.none, padding: spacing.s3, gap: spacing.s2 },
  offline: { gap: spacing.s2 },
  inline: { flexDirection: "row", alignItems: "center", gap: spacing.s2 },
  shrink: { flexShrink: 1 },
  dev: { marginTop: spacing.section, gap: spacing.s2 },
  devButtons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.s2 },
  devButton: {
    minHeight: size.touchMin,
    paddingHorizontal: spacing.s3,
    justifyContent: "center",
    borderRadius: radius.button,
  },
});
