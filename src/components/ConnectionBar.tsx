import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

import { A11Y_GROUP } from "./a11yGroup";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { motion, size, spacing, textStyle } from "@/theme/theme";
import type { ConnectionBarProps, IconName } from "@/types/components";

import { connectionBarText } from "./connectionBarText";
import { Icon } from "./Icon";
import { useReduceMotion, useSpin } from "./motion";

/** C03: sync progress bar is 3 dp at the bottom edge. */
const PROGRESS_HEIGHT = 3;

/**
 * C03 sync progress: the 3 dp bar grows with scaleX from the left edge
 * (transformOrigin left), never with width, so it stays on the native driver.
 */
function useProgress(ratio: number, reduceMotion: boolean) {
  const value = useRef(new Animated.Value(ratio)).current;

  useEffect(() => {
    if (reduceMotion) {
      value.setValue(ratio);
      return;
    }
    Animated.timing(value, {
      toValue: ratio,
      duration: motion.statusChange.duration,
      easing: Easing.bezier(...motion.statusChange.easing),
      useNativeDriver: true,
    }).start();
  }, [ratio, reduceMotion, value]);

  return value;
}

/**
 * C03 · ConnectionBar – always right above the tab bar. Says where the data
 * comes from and how many messages wait. Polite live region; never takes focus.
 */
export function ConnectionBar({
  state,
  detail,
  compactDetail,
  queued,
  syncProgress,
  trailing,
  syncKind = "messages",
  announce = true,
  testID,
}: ConnectionBarProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const reduceMotion = useReduceMotion();

  const syncing = state === "syncing";
  const online = state === "online";
  const done = syncProgress?.done ?? 0;
  const total = syncProgress?.total ?? queued;
  const ratio = total > 0 ? Math.min(1, done / total) : 0;

  // C03: the sync icon turns only while syncing (motion.syncSpin); still under reduced motion.
  const spin = useSpin(syncing, !reduceMotion);
  const progress = useProgress(ratio, reduceMotion);

  const icon: IconName = syncing ? "sync" : online ? "signal" : "noSignal";
  const labelColor = syncing ? c.textOnLaminate : c.textOffline;
  const metaColor = syncing ? c.textOnLaminate : c.textSecondary;
  const iconColor = syncing ? c.textOnLaminate : c.offline;

  const stateWord = online ? strings.connection.online : strings.connection.offline;
  const showQueue = !syncing && queued > 0;
  const datasets = syncKind === "datasets";
  // 200 %: one line, so the bar stays 56 high (K); TalkBack reads the full a11yLabel below.
  const compact = level === 2;
  const text = connectionBarText(
    { state, detail, compactDetail, queued, done, total, trailing, syncKind },
    compact,
  );
  const oneLine = compact ? ({ numberOfLines: 1, ellipsizeMode: "tail" } as const) : null;

  let a11yLabel: string;
  if (syncing) {
    a11yLabel = datasets ? strings.dataPack.bar.a11y(done, total) : strings.connection.a11y.syncing(done, total);
  } else {
    a11yLabel = `${stateWord}. ${detail}.`;
    if (showQueue) a11yLabel += ` ${strings.connection.a11y.queued(queued)}`;
    if (trailing) a11yLabel += ` ${trailing}.`;
  }

  const frame = syncing
    ? { backgroundColor: c.laminate, borderColor: c.laminate, borderStyle: "solid" as const }
    : online
      ? { backgroundColor: c.background, borderColor: c.divider, borderStyle: "solid" as const }
      : { backgroundColor: c.background, borderColor: c.offline, borderStyle: "dashed" as const };
  const frameWidth = online || syncing ? theme.borderWidth.hairline : theme.borderWidth.offline;

  return (
    <View
      testID={testID}
      {...A11Y_GROUP}
      accessibilityRole="text"
      accessibilityLabel={a11yLabel}
      accessibilityLiveRegion={announce ? "polite" : "none"}
      style={[
        styles.bar,
        frame,
        { minHeight: size.connectionBar[level], borderWidth: frameWidth },
      ]}
    >
      <Animated.View style={{ transform: [{ rotate: spin }] }}>
        <Icon name={icon} size={size.iconSmall} color={iconColor} />
      </Animated.View>

      {/* The only part that shrinks: at 200 % a too long detail ends with „…”, the state word stays. */}
      <Text
        allowFontScaling={false}
        {...oneLine}
        style={[styles.shrink, textStyle("barLabel", level), { color: labelColor }]}
      >
        {text.lead}
        {text.detail === null ? null : (
          <Text allowFontScaling={false} style={[textStyle("barMeta", level), { color: metaColor }]}>
            {strings.common.separator}
            {text.detail}
          </Text>
        )}
      </Text>

      {text.queue !== null ? (
        <View style={[styles.end, styles.queue]}>
          {text.queueIcon ? <Icon name="clock" size={size.iconSmall} color={labelColor} /> : null}
          <Text allowFontScaling={false} {...oneLine} style={[textStyle("barLabel", level), { color: labelColor }]}>
            {text.queue}
          </Text>
        </View>
      ) : null}

      {text.right !== null ? (
        <Text
          allowFontScaling={false}
          {...oneLine}
          style={[text.queue !== null ? null : styles.end, textStyle("barLabel", level), { color: labelColor }]}
        >
          {text.right}
        </Text>
      ) : null}

      {syncing ? (
        <Animated.View
          style={[
            styles.progress,
            { backgroundColor: c.textOnLaminate, transform: [{ scaleX: progress }] },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s2,
    paddingHorizontal: spacing.screen,
  },
  shrink: { flexShrink: 1 },
  end: { marginLeft: "auto" },
  queue: { flexDirection: "row", alignItems: "center", gap: spacing.s1 },
  progress: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: PROGRESS_HEIGHT,
    transformOrigin: "left",
  },
});
