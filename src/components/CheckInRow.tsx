import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { A11Y_GROUP } from "./a11yGroup";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { size, spacing, textStyle } from "@/theme/theme";
import type { CheckInRowProps } from "@/types/components";

import { Icon } from "./Icon";

/**
 * S09 row at 100 % text: 12 + 27 (title) + 4 + 16 (meta) + 12 + 1 dp separator
 * = size.listRowMin – use in getItemLayout. 150 % / 200 %: height by content.
 */
export const CHECK_IN_ROW_HEIGHT = size.listRowMin;

/**
 * S09 / E09 · Koncert z check-inem. Not pressable: one TalkBack stop
 * („text”) with the label from the mapper. Pin in the success colour
 * (the confirmed / check-in colour; blue in the colour-vision theme),
 * title, meta „S1 Główna · Pt 20:22”, pass number on the right when known.
 * At 200 % the number moves under the meta instead of squeezing the title.
 */
function CheckInRowBase({ title, meta, serial, accessibilityLabel, testID }: CheckInRowProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const compact = level === 0;
  const serialBelow = level === 2;

  const serialText = serial ? (
    <Text allowFontScaling={false} style={[textStyle("tagMeta", level), { color: c.textSecondary }]}>
      {strings.plan.pass.serial(serial)}
    </Text>
  ) : null;

  return (
    <View
      testID={testID}
      {...A11Y_GROUP}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.row,
        compact ? { height: CHECK_IN_ROW_HEIGHT } : { minHeight: CHECK_IN_ROW_HEIGHT },
        { borderBottomColor: c.divider, borderBottomWidth: theme.borderWidth.hairline },
      ]}
    >
      <Icon name="pin" size={size.icon} color={c.success} />
      <View style={styles.text}>
        <Text
          allowFontScaling={false}
          {...(compact ? { numberOfLines: 1 } : null)}
          style={[textStyle("cardName", level), { color: c.textPrimary }]}
        >
          {title}
        </Text>
        <Text
          allowFontScaling={false}
          {...(compact ? { numberOfLines: 1 } : null)}
          style={[textStyle("statusMeta", level), { color: c.textSecondary }]}
        >
          {meta}
        </Text>
        {serialBelow ? serialText : null}
      </View>
      {serialBelow ? null : serialText}
    </View>
  );
}

export const CheckInRow = memo(CheckInRowBase);

const styles = StyleSheet.create({
  // S09: columns pin 24 · text 1fr · number auto, gap 12 (as the C08 row).
  row: { flexDirection: "row", alignItems: "center", gap: spacing.s3, paddingVertical: spacing.s3 },
  text: { flex: 1, gap: spacing.s1 },
});
