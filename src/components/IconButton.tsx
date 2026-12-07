import { Animated, Pressable, StyleSheet } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius, size, type Theme } from "@/theme/theme";
import type { ButtonSurface, IconButtonProps } from "@/types/components";

import { useFocusRing } from "@/hooks/useFocusRing";

import { FocusRing } from "./FocusRing";
import { Icon } from "./Icon";
import { usePressScale } from "./motion";

/** C09: secondary border on laminate / accent zone is 2 dp of ink. */
const INK_BORDER_WIDTH = 2;

function iconButtonColors(
  theme: Theme,
  surface: ButtonSurface,
  selected: boolean,
  disabled: boolean,
  emphasis: IconButtonProps["emphasis"],
) {
  const c = theme.colors;
  const ink = c.textOnLaminate;
  const transparent = "transparent";

  if (disabled) {
    return {
      background: transparent,
      backgroundPressed: transparent,
      foreground: c.textDisabled,
      border: c.divider,
      borderWidth: theme.borderWidth.control,
    };
  }
  if (emphasis === "accent") {
    return {
      background: c.accent,
      backgroundPressed: c.accentPressed,
      foreground: c.textOnAccent,
      border: c.accent,
      borderWidth: 0,
    };
  }
  if (surface === "dark") {
    return selected
      ? { background: c.laminate, backgroundPressed: c.laminate, foreground: ink, border: c.laminate, borderWidth: 0 }
      : {
          background: transparent,
          backgroundPressed: c.surfaceRaised,
          foreground: c.textPrimary,
          border: c.border,
          borderWidth: theme.borderWidth.control,
        };
  }
  return selected
    ? { background: ink, backgroundPressed: ink, foreground: c.laminate, border: ink, borderWidth: 0 }
    : { background: transparent, backgroundPressed: transparent, foreground: ink, border: ink, borderWidth: INK_BORDER_WIDTH };
}

/** C09 · IconButton – 48 × 48, icon 24, label required (no visible text). */
export function IconButton({
  icon,
  accessibilityLabel,
  accessibilityHint,
  selected,
  emphasis,
  bare = false,
  surface,
  disabled,
  onPress,
}: IconButtonProps) {
  const { theme } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const focus = useFocusRing();
  const framed = iconButtonColors(theme, surface, selected === true, disabled, emphasis);
  // bare: no frame and no fill – the eye in S01, ⋯ in C08. Pressed = a faint fill.
  const colors = bare
    ? {
        ...framed,
        background: "transparent",
        backgroundPressed: surface === "dark" ? theme.colors.surfaceRaised : theme.colors.laminateTrack,
        foreground: disabled ? theme.colors.textDisabled : surface === "dark" ? theme.colors.textSecondary : theme.colors.textOnLaminate,
        border: "transparent",
        borderWidth: 0,
      }
    : framed;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      style={styles.hit}
    >
      {({ pressed }) => (
        <>
          <Animated.View
            style={[
              styles.body,
              {
                backgroundColor: pressed ? colors.backgroundPressed : colors.background,
                borderColor: colors.border,
                borderWidth: colors.borderWidth,
                transform: [{ scale }],
              },
            ]}
          >
            <Icon name={icon} size={size.icon} color={colors.foreground} />
          </Animated.View>
          {/* bare: the 48 dp box spills into clipped edges (C08 ⋯ in the pass), so the ring stays inside it. */}
          <FocusRing
            visible={focus.focused}
            placement={bare ? "inside" : "outside"}
            surface={bare && surface === "laminate" ? "laminate" : "dark"}
          />
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: size.iconButton, height: size.iconButton },
  body: {
    flex: 1,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
  },
});
