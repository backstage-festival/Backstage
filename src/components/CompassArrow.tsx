import { Animated, StyleSheet, Text, View } from "react-native";

import { A11Y_GROUP } from "./a11yGroup";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, size, spacing, textStyle } from "@/theme/theme";
import type { CompassArrowProps } from "@/types/components";

import { Icon } from "./Icon";
import { useCompassRotation, useReduceMotion } from "./motion";

/** C06: ring 296 dp, 260 dp at 200 % text. */
const RING_XL = 260;
const RING_BORDER_FACTOR = 2;
/** C06 arrow: head up, notch at the bottom. Width and notch depth as a share of the height. */
const ARROW_WIDTH_RATIO = 0.72;
const ARROW_NOTCH_RATIO = 0.28;
/** C06: 3 dp outline in the background colour, so the arrow stands off the ring. */
const ARROW_OUTLINE = 3;
/** Text inside the ring keeps clear of the border. */
const RING_TEXT_RATIO = 0.7;
/** E07b dial: 8 ticks every 45°, the one over „N” is long. */
const TICK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const TICK_LONG = spacing.s6;
const TICK_SHORT = spacing.s3;

/** One tick: a full-ring layer turned by `angle`, the tick at its top edge. Static transform inside the dial layer. */
function Tick({ angle, ring, color, width }: { angle: number; ring: number; color: string; width: number }) {
  const length = angle === 0 ? TICK_LONG : TICK_SHORT;
  return (
    <View style={[styles.tickLayer, { width: ring, height: ring, transform: [{ rotate: `${angle}deg` }] }]}>
      <View style={{ width, height: length, backgroundColor: color }} />
    </View>
  );
}

const t = strings.tent.compass;

interface ArrowShapeProps {
  height: number;
  color: string;
  notchColor: string | null;
}

/**
 * Arrow drawn with the border trick: two right-triangle halves make the head,
 * a third triangle in the background colour cuts the notch. Sharp at any size
 * (the navArrow icon is a 96 px bitmap and blurs at 184 dp).
 */
function ArrowShape({ height, color, notchColor }: ArrowShapeProps) {
  const half = Math.round((height * ARROW_WIDTH_RATIO) / 2);
  const notch = Math.round(height * ARROW_NOTCH_RATIO);
  return (
    <View style={{ width: half * 2, height }}>
      <View style={styles.halves}>
        <View
          style={[
            styles.triangle,
            { borderLeftWidth: half, borderBottomWidth: height, borderBottomColor: color },
          ]}
        />
        <View
          style={[
            styles.triangle,
            { borderRightWidth: half, borderBottomWidth: height, borderBottomColor: color },
          ]}
        />
      </View>
      {notchColor ? (
        <View
          style={[
            styles.triangle,
            styles.notch,
            { borderLeftWidth: half, borderRightWidth: half, borderBottomWidth: notch, borderBottomColor: notchColor },
          ]}
        />
      ) : null}
    </View>
  );
}

/**
 * C06 · CompassArrow – ring with the N mark, the arrow (guiding) or a state
 * message, then distance, walking time and „<opis> · ±8 m” under the ring.
 * Rotation (board A): the arrow turns to `bearingDeg` (bearing − heading), the
 * dial (ticks + „N”) turns with the phone by −`headingDeg`, so „N” points north.
 * Both use useCompassRotation: shortest turn, < 2° ignored, 150 ms
 * motion.compass on the native driver; instant under reduced motion. Without
 * a heading (calibrating / noHeading / locating / noFix) the dial stays at 0.
 * The whole block is one TalkBack stop; its label is throttled by the caller.
 */
export function CompassArrow({
  state,
  bearingDeg,
  headingDeg,
  distance,
  walk,
  accuracy,
  targetName,
  description,
  accessibilityLabel,
  testID,
}: CompassArrowProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const ring = level === 2 ? RING_XL : size.compassRing;
  const arrow = Math.min(size.compassArrow, ring - spacing.s12 * 2);
  const textWidth = ring * RING_TEXT_RATIO;
  const ringBorder = theme.borderWidth.control * RING_BORDER_FACTOR;

  const ringInner = ring - ringBorder * 2;
  const animate = !useReduceMotion();
  const arrowRotate = useCompassRotation(bearingDeg, animate);
  const dialRotate = useCompassRotation(headingDeg === null ? 0 : -headingDeg, animate);

  const message = (title: string, body: string, color: string, warning: boolean) => (
    <View style={[styles.message, { maxWidth: textWidth }]}>
      {warning ? <Icon name="warning" size={size.icon} color={color} /> : null}
      <Text allowFontScaling={false} style={[textStyle("status", level), styles.center, { color }]}>
        {title}
      </Text>
      <Text allowFontScaling={false} style={[textStyle("bodyS", level), styles.center, { color: c.textSecondary }]}>
        {body}
      </Text>
    </View>
  );

  return (
    <View
      testID={testID}
      {...A11Y_GROUP}
      accessibilityLabel={accessibilityLabel}
      accessibilityLiveRegion="polite"
      style={styles.block}
    >
      <View
        style={[
          styles.ring,
          { width: ring, height: ring, borderColor: c.border, borderWidth: ringBorder },
        ]}
      >
        {/* Dial: turns with the phone (−heading); the ticks keep their static 45° layout inside it. */}
        <Animated.View style={[styles.dial, { width: ringInner, height: ringInner, transform: [{ rotate: dialRotate }] }]}>
          {TICK_ANGLES.map((angle) => (
            // E07b: the long tick over „N” is light, the other seven take the ring colour.
            <Tick key={angle} angle={angle} ring={ringInner} color={angle === 0 ? c.textPrimary : c.border} width={ringBorder} />
          ))}
          <Text allowFontScaling={false} style={[textStyle("eyebrow", level), styles.north, { color: c.textPrimary }]}>
            {t.north}
          </Text>
        </Animated.View>
        {state === "guiding" ? (
          <Animated.View style={{ transform: [{ rotate: arrowRotate }] }}>
            <View style={styles.arrowStack}>
              <ArrowShape height={arrow + ARROW_OUTLINE * 4} color={c.background} notchColor={null} />
              <View style={styles.arrowOnTop}>
                <ArrowShape height={arrow} color={c.accent} notchColor={c.background} />
              </View>
            </View>
          </Animated.View>
        ) : null}
        {state === "near" ? message(t.near(distance), t.nearBody, c.textPrimary, false) : null}
        {state === "calibrating" ? message(t.calibrating, t.calibratingBody, c.warning, true) : null}
        {state === "noHeading" ? message(t.noHeading, t.noHeadingBody, c.textPrimary, false) : null}
        {/* 07b without a GPS fix: no arrow (no direction yet), distance „–” under the ring. */}
        {state === "locating" ? message(t.locating, t.locatingBody, c.textPrimary, false) : null}
        {/* S07 „Brak sygnału GPS”: warning icon in the error colour; „Spróbuj ponownie” is the screen's button. */}
        {state === "noFix" ? message(t.noFix, t.noFixBody, c.error, true) : null}
      </View>

      {/* E07b: left-aligned under the dial, the time at the right edge on the distance baseline. */}
      <View style={styles.below}>
        <View style={[styles.data, level === 2 ? styles.dataStacked : null]}>
          <Text allowFontScaling={false} style={[textStyle("dataXXL", level), { color: c.textPrimary }]}>
            {distance}
          </Text>
          {walk ? (
            <Text allowFontScaling={false} style={[textStyle("data", level), { color: c.textSecondary }]}>
              {walk}
            </Text>
          ) : null}
        </View>
        <Text allowFontScaling={false} style={[textStyle("label", level), { color: c.textPrimary }]}>
          {t.meta(targetName, accuracy)}
        </Text>
        {description ? (
          <Text allowFontScaling={false} style={[textStyle("bodyM", level), { color: c.textSecondary }]}>
            {description}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { alignItems: "center", gap: spacing.s3 },
  ring: { borderRadius: radius.round, alignItems: "center", justifyContent: "center" },
  dial: { position: "absolute", alignItems: "center", justifyContent: "center" },
  north: { position: "absolute", top: TICK_LONG + spacing.s1 },
  tickLayer: { position: "absolute", alignItems: "center" },
  halves: { flexDirection: "row" },
  triangle: {
    width: 0,
    height: 0,
    backgroundColor: "transparent",
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  notch: { position: "absolute", bottom: 0, left: 0 },
  arrowStack: { alignItems: "center", justifyContent: "center" },
  arrowOnTop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  message: { alignItems: "center", gap: spacing.s1 },
  center: { textAlign: "center" },
  below: { alignSelf: "stretch", gap: spacing.s1 },
  data: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.s3 },
  dataStacked: { flexDirection: "column", alignItems: "flex-start", gap: spacing.s1 },
});
