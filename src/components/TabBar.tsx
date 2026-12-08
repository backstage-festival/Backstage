import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { size, spacing, textStyle } from "@/theme/theme";
import type { TabBarProps } from "@/types/components";

import { CountBadge } from "./CountBadge";
import { Icon } from "./Icon";
import { tabAccessibilityLabel } from "./tabBarItems";

/** C10 pkt 1: active indicator 32 × borderWidth.indicator at the top edge of the bar. */
const INDICATOR_WIDTH = 32;
/** C10 pkt 4: badge box 18 × 18 at top −7, left 16 of the icon; its 2 dp outline sits outside the box. */
const BADGE_TOP = -7;
const BADGE_LEFT = 16;
const BADGE_OUTLINE = 2;

/**
 * C10 · TabBar – five tabs, each the full bar height as its touch target.
 * Active = indicator + textPrimary + tabLabelActive; no fill under it (E04/E06).
 * Labels always visible. The CountBadge cuts itself out with colors.background,
 * so the bar has that background too.
 */
export function TabBar({ items, active, onSelect }: TabBarProps) {
  const { theme, level } = useTheme();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  const barHeight = size.tabBar[level];

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={strings.tabs.navigation}
      style={[
        styles.bar,
        { backgroundColor: c.background, height: barHeight + insets.bottom, paddingBottom: insets.bottom },
      ]}
    >
      {items.map((item, index) => {
        const selected = item.id === active;
        const color = selected ? c.textPrimary : c.textSecondary;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tabAccessibilityLabel(item, index, items.length)}
            onPress={() => onSelect(item.id)}
            style={styles.tab}
          >
            {selected ? (
              <View
                style={[styles.indicator, { height: theme.borderWidth.indicator, backgroundColor: c.textPrimary }]}
              />
            ) : null}
            <View style={styles.icon}>
              <Icon name={item.icon} size={size.icon} color={color} />
              {item.badge ? (
                <View style={styles.badge}>
                  <CountBadge value={item.badge.value} tone={item.badge.tone} />
                </View>
              ) : null}
            </View>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              android_hyphenationFrequency="none"
              style={[textStyle(selected ? "tabLabelActive" : "tabLabel", level), { color }]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row" },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.s1,
  },
  indicator: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    width: INDICATOR_WIDTH,
  },
  icon: { position: "relative", width: size.icon, height: size.icon },
  badge: {
    position: "absolute",
    top: BADGE_TOP - BADGE_OUTLINE,
    left: BADGE_LEFT - BADGE_OUTLINE,
  },
});
