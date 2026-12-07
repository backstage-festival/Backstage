import { memo, useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useFocusRing } from "@/hooks/useFocusRing";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, size, spacing, textStyle } from "@/theme/theme";
import type { SettingSwitchProps } from "@/types/components";

import { FocusRing } from "./FocusRing";
import { Icon } from "./Icon";

/** Switch track 52 × 32, square thumb 24 (E11; no animation – the thumb jumps, H03-safe). */
const TRACK = { width: 52, height: 32 } as const;
const THUMB = 24;
const THUMB_ICON = 16;

/**
 * S10 setting row: title, optional description and a switch. The whole row is
 * one touch target and one TalkBack stop („Wysoki kontrast, przełącznik, włączone”).
 * The thumb carries a check icon when on, so the state never relies on colour only.
 */
function SettingSwitchBase({ title, description, value, onValueChange, testID }: SettingSwitchProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const toggle = useCallback(() => onValueChange(!value), [onValueChange, value]);
  const focus = useFocusRing();

  return (
    <Pressable
      testID={testID}
      onPress={toggle}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={description}
      accessibilityState={{ checked: value }}
      style={({ pressed }) => [
        styles.row,
        { minHeight: size.listRowMin, borderBottomColor: c.divider, borderBottomWidth: theme.borderWidth.hairline },
        level === 2 ? styles.stacked : null,
        pressed ? { backgroundColor: c.surfaceRaised } : null,
      ]}
    >
      <View style={styles.text}>
        <Text allowFontScaling={false} style={[textStyle("settingTitle", level), { color: c.textPrimary }]}>
          {title}
        </Text>
        {description ? (
          <Text allowFontScaling={false} style={[textStyle("bodyS", level), { color: c.textSecondary }]}>
            {description}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.track,
          value
            ? { backgroundColor: c.accent, justifyContent: "flex-end" }
            : { borderColor: c.textPrimary, borderWidth: theme.borderWidth.control, justifyContent: "flex-start" },
        ]}
      >
        <View style={[styles.thumb, { backgroundColor: value ? c.textOnAccent : c.textSecondary }]}>
          {value ? <Icon name="inPlan" size={THUMB_ICON} color={c.accent} /> : null}
        </View>
      </View>
      <FocusRing visible={focus.focused} radius={0} placement="list" />
    </Pressable>
  );
}

export const SettingSwitch = memo(SettingSwitchBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s4,
    paddingVertical: spacing.s3,
  },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  text: { flexShrink: 1, flexGrow: 1, gap: spacing.s1 },
  track: {
    width: TRACK.width,
    height: TRACK.height,
    borderRadius: radius.tag,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: (TRACK.height - THUMB) / 2,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: radius.tag,
    alignItems: "center",
    justifyContent: "center",
  },
});
