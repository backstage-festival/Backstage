import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { size, spacing, textStyle, type Theme } from "@/theme/theme";
import type { DatasetRowProps, DatasetRowState } from "@/types/components";

import { Icon } from "./Icon";
import { StatusTag } from "./StatusTag";

/** C13: padding 11 / 0, columns 24 · 1fr · auto, progress 4. */
const PAD_VERTICAL = 11;
const ICON_COLUMN = 24;
const BAR_HEIGHT = 4;

export interface DatasetRowColors {
  readonly icon: string;
  readonly name: string;
  readonly meta: string;
  /** Bar fill; null = no bar in this state. */
  readonly bar: string | null;
  readonly track: string;
  readonly trailing: string;
  readonly divider: string;
}

/** C13 colours per state. The bar shows only while downloading (ink) and after a failure (error). */
export function datasetRowColors(theme: Theme, state: DatasetRowState): DatasetRowColors {
  const c = theme.colors;
  return {
    icon: c.textPrimary,
    name: c.textPrimary,
    meta: c.textSecondary,
    bar: state === "downloading" ? c.textPrimary : state === "failed" ? c.error : null,
    track: c.surfaceRaised,
    trailing: state === "done" ? c.success : state === "downloading" ? c.textPrimary : c.textSecondary,
    divider: c.divider,
  };
}

function Trailing({ state, percent, color }: { state: DatasetRowState; percent?: string; color: string }) {
  const { level } = useTheme();
  const r = strings.prepare.row;
  switch (state) {
    case "done":
      return <Icon name="inPlan" size={size.icon} color={color} />;
    case "downloading":
      return (
        <Text allowFontScaling={false} style={[textStyle("data", level), { color }]}>
          {percent ?? ""}
        </Text>
      );
    case "waiting":
      return (
        <Text allowFontScaling={false} style={[textStyle("label", level), { color }]}>
          {r.waiting}
        </Text>
      );
    case "missing":
      return (
        <Text allowFontScaling={false} style={[textStyle("label", level), { color }]}>
          {r.missing}
        </Text>
      );
    case "stale":
      return <StatusTag label={r.stale} tone="warning" fill="solid" />;
    case "failed":
      return <StatusTag label={r.failed} tone="error" fill="outline" />;
  }
}

/**
 * C13 · DatasetRow – one dataset on S02. The whole row is a single TalkBack
 * stop; the label comes ready from the mapper. At 200 % the right column
 * moves under the meta, so the name keeps the full width.
 */
function DatasetRowView({ name, meta, metaTail, state, progress, icon, percent, accessibilityLabel, testID }: DatasetRowProps) {
  const { theme, level } = useTheme();
  const colors = datasetRowColors(theme, state);
  const stacked = level === 2;
  const trailing = <Trailing state={state} percent={percent} color={colors.trailing} />;
  const showBar = colors.bar !== null && progress !== undefined;

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel}
      style={[styles.row, { borderBottomColor: colors.divider, borderBottomWidth: theme.borderWidth.hairline }]}
    >
      <View style={styles.iconColumn}>
        <Icon name={icon} size={size.icon} color={colors.icon} />
      </View>
      <View style={styles.main}>
        <Text allowFontScaling={false} style={[textStyle("rowName", level), { color: colors.name }]}>
          {name}
        </Text>
        <Text allowFontScaling={false} style={[textStyle("labelMeta", level), { color: colors.meta }]}>
          {meta}
          {metaTail ? (
            // E02b: „ok. 20 s” keeps its lowercase after the uppercase meta.
            <Text style={styles.noCaps}>
              {strings.common.separator}
              {metaTail}
            </Text>
          ) : null}
        </Text>
        {showBar ? (
          <View style={[styles.track, { backgroundColor: colors.track }]}>
            <View
              style={[
                styles.fill,
                { backgroundColor: colors.bar ?? undefined, width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` },
              ]}
            />
          </View>
        ) : null}
        {stacked ? <View style={styles.trailingStacked}>{trailing}</View> : null}
      </View>
      {stacked ? null : <View style={styles.trailing}>{trailing}</View>}
    </View>
  );
}

export const DatasetRow = memo(DatasetRowView);

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s3,
    paddingVertical: PAD_VERTICAL,
  },
  iconColumn: { width: ICON_COLUMN, alignItems: "center" },
  main: { flex: 1, gap: spacing.s1 },
  noCaps: { textTransform: "none" },
  track: { height: BAR_HEIGHT, marginTop: spacing.s1, overflow: "hidden" },
  fill: { height: BAR_HEIGHT },
  trailing: { flexShrink: 0, alignItems: "flex-end" },
  trailingStacked: { alignSelf: "flex-start", marginTop: spacing.s1 },
});
