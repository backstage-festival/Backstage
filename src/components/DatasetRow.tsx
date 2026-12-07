import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { A11Y_GROUP } from "./a11yGroup";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { size, spacing, textStyle, type Theme } from "@/theme/theme";
import type { DatasetRowProps, DatasetRowState } from "@/types/components";

import { Icon } from "./Icon";
import { StatusTag } from "./StatusTag";

/** C13: padding 11 / 0, columns 24 · 1fr · auto. */
const PAD_VERTICAL = 11;
const ICON_COLUMN = 24;

export interface DatasetRowColors {
  readonly icon: string;
  readonly name: string;
  readonly meta: string;
  readonly trailing: string;
  readonly divider: string;
}

/**
 * C13 colours per state. No bar per row: the package download reports steps,
 * so S02 shows one bar for the whole package over the list.
 */
export function datasetRowColors(theme: Theme, state: DatasetRowState): DatasetRowColors {
  const c = theme.colors;
  return {
    icon: c.textPrimary,
    name: c.textPrimary,
    meta: c.textSecondary,
    trailing: state === "done" ? c.success : state === "downloading" ? c.textPrimary : c.textSecondary,
    divider: c.divider,
  };
}

function Trailing({ state, color }: { state: DatasetRowState; color: string }) {
  const { level } = useTheme();
  const r = strings.prepare.row;
  const word = (label: string) => (
    <Text allowFontScaling={false} style={[textStyle("label", level), { color }]}>
      {label}
    </Text>
  );
  switch (state) {
    case "done":
      return <Icon name="inPlan" size={size.icon} color={color} />;
    case "downloading":
      return word(r.downloading);
    case "waiting":
      return word(r.waiting);
    case "missing":
      return word(r.missing);
    case "stale":
      return <StatusTag label={r.stale} tone="warning" fill="solid" />;
    case "failed":
      return <StatusTag label={r.failed} tone="error" fill="outline" />;
  }
}

/**
 * C13 · DatasetRow – one row on S02. The whole row is a single TalkBack
 * stop; the label comes ready from the mapper. At 200 % the right column
 * moves under the meta, so the name keeps the full width.
 */
function DatasetRowView({ name, meta, state, icon, accessibilityLabel, testID }: DatasetRowProps) {
  const { theme, level } = useTheme();
  const colors = datasetRowColors(theme, state);
  const stacked = level === 2;
  const trailing = <Trailing state={state} color={colors.trailing} />;

  return (
    <View
      testID={testID}
      {...A11Y_GROUP}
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
        {meta ? (
          <Text allowFontScaling={false} style={[textStyle("labelMeta", level), { color: colors.meta }]}>
            {meta}
          </Text>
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
  trailing: { flexShrink: 0, alignItems: "flex-end" },
  trailingStacked: { alignSelf: "flex-start", marginTop: spacing.s1 },
});
