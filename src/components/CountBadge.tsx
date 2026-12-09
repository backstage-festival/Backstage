import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius, size, spacing, textStyle, type Theme } from "@/theme/theme";
import type { CountBadgeProps, CountBadgeTone } from "@/types/components";

import { countBadgeText } from "./countBadgeText";

/** C10 pkt 4: 2 dp ring in colors.background that cuts the badge out of the icon. */
const OUTLINE_WIDTH = 2;

/**
 * The badge keeps the 100 % text size at every level: size.badgeCount is one value
 * (not leveled) and the C10 200 % board draws the same 18 dp badge.
 */
const TEXT = textStyle("code", 0);

function toneFrame(theme: Theme, tone: CountBadgeTone) {
  const c = theme.colors;
  switch (tone) {
    case "count":
      return {
        box: { backgroundColor: c.accent },
        text: c.textOnAccent,
      };
    case "queued":
      return {
        box: {
          backgroundColor: "transparent",
          borderColor: c.offline,
          borderWidth: theme.borderWidth.offline,
          borderStyle: "dashed" as const,
        },
        text: c.textPrimary,
      };
    case "new":
      return {
        box: { backgroundColor: c.laminate },
        text: c.textOnLaminate,
      };
  }
}

/**
 * C10 · CountBadge – decorative: TalkBack reads the count in the tab label
 * (strings.tabs.queued). Position over the icon (top −7, left 16) is the TabBar's job.
 * Only theme colours, so high contrast needs no special case here.
 */
export function CountBadge({ value, tone, max }: CountBadgeProps) {
  const { theme } = useTheme();
  const text = countBadgeText(value, tone, max);
  if (text === null) return null;

  const frame = toneFrame(theme, tone);

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.outline, { backgroundColor: theme.colors.background }]}
    >
      <View style={[styles.box, frame.box]}>
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[TEXT, styles.text, { color: frame.text }]}
        >
          {text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outline: {
    alignSelf: "flex-start",
    padding: OUTLINE_WIDTH,
    borderRadius: radius.tag + OUTLINE_WIDTH,
  },
  box: {
    minWidth: size.badgeCount,
    height: size.badgeCount,
    paddingHorizontal: spacing.s1,
    borderRadius: radius.tag,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { textAlign: "center", includeFontPadding: false },
});
