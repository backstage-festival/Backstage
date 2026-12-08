import { useEffect, useMemo, useRef } from "react";
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, Vibration, View } from "react-native";

import { A11Y_GROUP } from "./a11yGroup";
import { useFocusRing } from "@/hooks/useFocusRing";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { motion, radius, size, spacing, textStyle, type TextLevel, type Theme } from "@/theme/theme";
import type { LeaveNowAlertProps } from "@/types/components";

import { Button } from "./Button";
import { FocusRing } from "./FocusRing";
import { inertPressableProps, useInert } from "./inert";
import { Icon } from "./Icon";
import { usePulse, useReduceMotion } from "./motion";
import { LEAVE_NOW_VIBRATION_PATTERN, shouldVibrateOnAppear } from "./motionRules";
import { snoozeLabel } from "./snoozeLabel";

/** C02 padding 6 · 6 · 12 · 38 (left leaves room for the slot); 200 %: 14 · 12 · 14 · 38. */
const PAD = { top: 6, right: 6, bottom: 12, left: 38 } as const;
const PAD_XL = { top: 14, right: 12, bottom: 14, left: 38 } as const;
/** C02 slot („dziurka”): 10 × 48, left 14, top 20. */
const SLOT = { width: 10, height: 48, left: 14, top: 20 } as const;
/** C02 static frame: 3 dp background, then 3 dp textPrimary (two Views). */
const FRAME = 3;
/** C02 gaps: content 4; buttons margin-top 6, gap 8; „Za 5 min” frame 2. */
const CONTENT_GAP = spacing.s1;
const BUTTONS_MARGIN = 6;
const INK_BORDER = 2;
const TAG_PAD = { vertical: 1, horizontal: 4 } as const;
/** Board A pulse ring: opacity 0,9 → 0 (only fades, no flashing). */
const PULSE_OPACITY_TO = 0;

/** Level 0 button row: „Prowadź” takes (almost) all spare room while the two share a line. */
const GUIDE_GROW = 100;

function AlertAction({
  label,
  accessibilityLabel,
  hint,
  disabled,
  icon,
  onPress,
  theme,
  level,
}: {
  label: string;
  accessibilityLabel: string;
  hint: string;
  disabled: boolean;
  icon?: "bellOff";
  onPress: () => void;
  theme: Theme;
  level: TextLevel;
}) {
  const c = theme.colors;
  const color = disabled ? c.accentPressed : c.textOnAccent;
  const focus = useFocusRing();
  const inert = useInert();
  return (
    <Pressable
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      {...inertPressableProps(inert)}
      style={[
        styles.action,
        { minHeight: size.button[level], borderColor: color },
        level > 0 ? styles.actionWide : styles.actionInRow,
      ]}
    >
      {icon ? <Icon name={icon} size={size.icon} color={color} /> : null}
      <Text allowFontScaling={false} style={[textStyle("button", level), { color }]}>
        {label}
      </Text>
      <FocusRing visible={focus.focused} />
    </Pressable>
  );
}

/**
 * C02 · LeaveNowAlert – „Wyjdź teraz” at the top of Plan.
 * Motion (board A): a ring under the card (3 dp accent, radius.pass) pulses
 * scaleX 1 → 1,04, scaleY 1 → 1,08, opacity 0,9 → 0 with motion.pulse in a
 * loop on the native driver. It never changes the layout, takes no touches and
 * is hidden from TalkBack. With reduced motion there is no loop: the alert gets
 * the static double frame (S10: „Alert nie pulsuje, tylko ma podwójną ramkę”)
 * and one vibration when it appears (not in the S10 preview). The S10 preview
 * pulses like Plan. Muted alerts neither pulse nor vibrate.
 * The container is not a TalkBack stop of its own: children are read in order
 * eyebrow → title → meta → buttons.
 */
// `kind` (stage / transit) changes only the copy, which the caller builds.
export function LeaveNowAlert({
  eyebrow,
  meta,
  announcement,
  textLabel,
  mode,
  snoozeMinutes,
  canSnooze,
  onGuide,
  onSnooze,
  onMute,
  preview = false,
  testID,
}: LeaveNowAlertProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const muted = mode === "muted";
  const reduceMotion = useReduceMotion();
  const pulse = usePulse(!muted && !reduceMotion);
  const ringMotion = useMemo(
    () => ({
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [motion.pulse.opacityFrom, PULSE_OPACITY_TO] }),
      transform: [
        { scaleX: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, motion.pulse.scaleX] }) },
        { scaleY: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, motion.pulse.scaleY] }) },
      ],
    }),
    [pulse],
  );
  const vibrated = useRef(false);
  const muteFocus = useFocusRing();

  useEffect(() => {
    // Board A: one vibration per alert instead of the pulse. Runs again when the
    // system reduced-motion flag resolves (async), but buzzes at most once.
    if (!shouldVibrateOnAppear({ reduceMotion, mode, preview, alreadyVibrated: vibrated.current })) return;
    vibrated.current = true;
    Vibration.vibrate([...LEAVE_NOW_VIBRATION_PATTERN]);
  }, [reduceMotion, mode, preview]);

  useEffect(() => {
    // An empty announcement (S10 live preview) is never read.
    if (!muted && announcement !== "") AccessibilityInfo.announceForAccessibility(announcement);
    // Announce once per alert, not on every re-render.
  }, [announcement, muted]);

  if (muted) {
    return (
      <View
        testID={testID}
        style={[styles.muted, { borderColor: c.border, borderWidth: theme.borderWidth.offline }]}
        {...A11Y_GROUP}
        accessibilityLabel={strings.leaveNow.muted}
      >
        <Icon name="bellOff" size={size.iconSmall} color={c.textSecondary} />
        <Text allowFontScaling={false} style={[textStyle("label", level), styles.shrink, { color: c.textSecondary }]}>
          {strings.leaveNow.muted}
        </Text>
      </View>
    );
  }

  const pad = level === 2 ? PAD_XL : PAD;
  const wide = level > 0;
  /** 100 %: „Wycisz” is the bell in the top-right corner; 150 / 200 % it is a button in the column. */
  const bell = !wide && !preview;
  // 200 %: „Za N min” – the full label does not fit 360 dp (snoozeLabel.ts); TalkBack reads it in full.
  const snoozeText = snoozeLabel(level, snoozeMinutes);
  const snoozeHint = canSnooze ? strings.leaveNow.a11y.snoozeHint : strings.leaveNow.a11y.snoozeDisabled;

  const card = (
    <View
      accessible={false}
      accessibilityLiveRegion="polite"
      style={[
        styles.card,
        {
          backgroundColor: c.accent,
          paddingTop: pad.top,
          paddingRight: pad.right,
          paddingBottom: pad.bottom,
          paddingLeft: pad.left,
        },
      ]}
    >
      <View style={[styles.slot, { backgroundColor: c.textOnAccent }]} />

      {/*
        C02 texts as one TalkBack stop: eyebrow → tag → title → meta in full sentences; the buttons
        follow. The eyebrow is inside, so touching it reads the group too; the bell sits over the
        group's top-right corner (absolute, drawn later, so a touch there hits the bell).
      */}
      <View {...A11Y_GROUP} accessibilityLabel={textLabel} style={styles.texts}>
        {/* With the bell: the old top row – 48 high, the eyebrow stops 8 dp before the bell. */}
        <View style={bell ? styles.eyebrowBesideBell : null}>
          <Text allowFontScaling={false} style={[textStyle("eyebrow", level), { color: c.textOnAccent }]}>
            {eyebrow}
          </Text>
        </View>
        {mode === "vibrationOnly" ? (
          <View style={[styles.tag, { borderColor: c.textOnAccent }]}>
            <Text allowFontScaling={false} style={[textStyle("tag", level), { color: c.textOnAccent }]}>
              {strings.leaveNow.vibrationOnly}
            </Text>
          </View>
        ) : null}

        <Text allowFontScaling={false} style={[textStyle("alertTitle", level), { color: c.textOnAccent }]}>
          {strings.leaveNow.title}
        </Text>
        <Text allowFontScaling={false} style={[textStyle("alertMeta", level), { color: c.textOnAccent }]}>
          {meta}
        </Text>
      </View>

      {bell ? (
        <Pressable
          onPress={onMute}
          onFocus={muteFocus.onFocus}
          onBlur={muteFocus.onBlur}
          accessibilityRole="button"
          accessibilityLabel={strings.leaveNow.a11y.mute}
          accessibilityHint={strings.leaveNow.a11y.muteHint}
          style={[styles.muteIcon, { top: pad.top, right: pad.right }]}
        >
          <Icon name="bellOff" size={size.icon} color={c.textOnAccent} />
          <FocusRing visible={muteFocus.focused} />
        </Pressable>
      ) : null}

      {/*
        Level 0: side by side while both labels fit, otherwise „Za n min” wraps
        under „Prowadź” (no word is broken). Both keep their natural width as the
        flex basis; the 100 : 1 grow ratio gives the spare room to „Prowadź” in
        one line, and lets the wrapped „Za n min” fill its own line.
      */}
      <View style={[styles.buttons, wide ? styles.buttonsColumn : null]}>
        <View style={wide ? null : styles.guide}>
          <Button
            label={strings.leaveNow.guide}
            variant="primary"
            surface="accent"
            icon="arrowRight"
            disabled={false}
            width="fill"
            accessibilityHint={strings.leaveNow.a11y.guideHint}
            onPress={onGuide}
          />
        </View>
        <AlertAction
          label={snoozeText}
          accessibilityLabel={strings.leaveNow.a11y.snooze(snoozeMinutes)}
          hint={snoozeHint}
          disabled={!canSnooze}
          onPress={onSnooze}
          theme={theme}
          level={level}
        />
        {wide && !preview ? (
          <AlertAction
            label={strings.leaveNow.mute}
            accessibilityLabel={strings.leaveNow.a11y.mute}
            hint={strings.leaveNow.a11y.muteHint}
            disabled={false}
            icon="bellOff"
            onPress={onMute}
            theme={theme}
            level={level}
          />
        ) : null}
      </View>
    </View>
  );

  if (!reduceMotion) {
    return (
      <View testID={testID}>
        {/* Drawn first, so it sits behind the card; absolute, so the layout does not change. */}
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.pulseRing, { borderColor: c.accent, borderWidth: theme.borderWidth.indicator }, ringMotion]}
        />
        {card}
      </View>
    );
  }
  return (
    <View testID={testID} style={[styles.frameOuter, { borderColor: c.textPrimary }]}>
      <View style={[styles.frameInner, { borderColor: c.background }]}>{card}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  pulseRing: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.pass },
  frameOuter: { borderWidth: FRAME, borderRadius: radius.pass + FRAME * 2 },
  frameInner: { borderWidth: FRAME, borderRadius: radius.pass + FRAME },
  card: { borderRadius: radius.pass, gap: CONTENT_GAP },
  /** Same gap as the card, so grouping the texts does not move them. */
  texts: { gap: CONTENT_GAP },
  slot: {
    position: "absolute",
    left: SLOT.left,
    top: SLOT.top,
    width: SLOT.width,
    height: SLOT.height,
    borderRadius: radius.round,
  },
  eyebrowBesideBell: { minHeight: size.touchMin, paddingRight: size.touchMin + spacing.s2 },
  muteIcon: {
    position: "absolute",
    width: size.touchMin,
    height: size.touchMin,
    alignItems: "center",
    justifyContent: "center",
  },
  shrink: { flexShrink: 1 },
  tag: {
    alignSelf: "flex-start",
    borderWidth: INK_BORDER / 2,
    borderRadius: radius.tag,
    paddingVertical: TAG_PAD.vertical,
    paddingHorizontal: TAG_PAD.horizontal,
  },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.s2, marginTop: BUTTONS_MARGIN, marginRight: spacing.s1 },
  buttonsColumn: { flexDirection: "column", flexWrap: "nowrap" },
  guide: { flexGrow: GUIDE_GROW, flexShrink: 1, flexBasis: "auto" },
  actionInRow: { flexGrow: 1, flexShrink: 1, flexBasis: "auto" },
  action: {
    minWidth: size.touchMin,
    borderWidth: INK_BORDER,
    borderRadius: radius.button,
    paddingHorizontal: spacing.s3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.s2,
  },
  actionWide: { alignSelf: "stretch" },
  muted: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
    borderStyle: "dashed",
    borderRadius: radius.button,
    padding: spacing.s3,
  },
});
