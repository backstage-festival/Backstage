import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { motion } from "@/theme/theme";

import { nextRotationTarget } from "./rotation";

/** System „reduce motion” (Android: remove animations), updated live. */
export function useSystemReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setReduced(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

/**
 * „Reduce motion”. Components use it to jump to the end state instead of
 * animating (H03, column „Ograniczony ruch”). The app setting (S10) wins;
 * null = system setting.
 */
export function useReduceMotion(): boolean {
  const { reduceMotion: override } = useTheme();
  const systemReduced = useSystemReduceMotion();
  return override ?? systemReduced;
}

/**
 * Press feedback: scale 1 → `to` with motion.press (120 ms). Kept under reduced
 * motion – it is a direct response to touch (H03).
 */
export function usePressScale(to: number = motion.press.scale) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = useCallback(
    (toValue: number) => {
      Animated.timing(scale, {
        toValue,
        duration: motion.press.duration,
        easing: Easing.bezier(...motion.press.easing),
        useNativeDriver: true,
      }).start();
    },
    [scale],
  );

  const onPressIn = useCallback(() => animateTo(to), [animateTo, to]);
  const onPressOut = useCallback(() => animateTo(1), [animateTo]);

  return { scale, onPressIn, onPressOut };
}

/**
 * Compass rotation (board A, „Obrót strzałki kompasu”; C06). Every new `angle`
 * moves the target by the shortest delta (|delta| < 2° is ignored), the value
 * stays unbounded so 350° → 10° turns forward. Animated.timing with
 * motion.compass (150 ms, no spring, no loop) on the native driver; the
 * previous animation is stopped first. `animate` false (reduced motion) jumps
 * to the target with setValue – the compass keeps working. Returns the rotate
 * string for `transform: [{ rotate }]`.
 */
export function useCompassRotation(angle: number, animate: boolean): Animated.AnimatedInterpolation<string> {
  const [rotation] = useState(() => new Animated.Value(0));
  const target = useRef(0);
  const rotate = useMemo(
    () =>
      rotation.interpolate({
        inputRange: [-360, 360],
        outputRange: ["-360deg", "360deg"],
        extrapolate: "extend",
      }),
    [rotation],
  );

  useEffect(() => {
    const next = nextRotationTarget(target.current, angle);
    if (next === target.current) return;
    target.current = next;
    rotation.stopAnimation();
    if (!animate) {
      rotation.setValue(next);
      return;
    }
    Animated.timing(rotation, {
      toValue: next,
      duration: motion.compass.duration,
      easing: Easing.bezier(...motion.compass.easing),
      useNativeDriver: true,
    }).start();
  }, [angle, animate, rotation]);

  // Reduced motion switched on mid-turn: finish at the target at once.
  useEffect(() => {
    if (animate) return;
    rotation.stopAnimation();
    rotation.setValue(target.current);
  }, [animate, rotation]);

  // No animation keeps running after the compass unmounts.
  useEffect(() => () => rotation.stopAnimation(), [rotation]);

  return rotate;
}

/**
 * Board A „Puls alertu »Wyjdź teraz«”: 0 → 1 over motion.pulse (1600 ms,
 * decelerate), looped without a pause, on the native driver. Inactive (reduced
 * motion, muted) stops the loop at once and parks the value at 0; turning it
 * back on restarts the loop. Callers map it to scale and opacity only.
 */
export function usePulse(active: boolean): Animated.Value {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    pulse.stopAnimation();
    pulse.setValue(0);
    if (!active) return undefined;
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: motion.pulse.duration,
        easing: Easing.bezier(...motion.pulse.easing),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  return pulse;
}

/**
 * Board A „Zmiana statusu wiadomości”: the sync icon turns with motion.syncSpin
 * (900 ms, linear, looped) while `active`; under reduced motion it stands still.
 * Returns the rotate string for `transform: [{ rotate }]`.
 */
export function useSpin(active: boolean, animate: boolean): Animated.AnimatedInterpolation<string> {
  const [rotation] = useState(() => new Animated.Value(0));
  const rotate = useMemo(
    () => rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }),
    [rotation],
  );

  useEffect(() => {
    rotation.stopAnimation();
    rotation.setValue(0);
    if (!active || !animate) return undefined;
    const loop = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: motion.syncSpin.duration,
        easing: Easing.bezier(...motion.syncSpin.easing),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [active, animate, rotation]);

  return rotate;
}
