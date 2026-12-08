import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/ThemeProvider";
import { radius as radiusTokens } from "@/theme/theme";

import { type FocusRingPlacement, type FocusRingSurface, focusRingColor, focusRingLayers } from "./focusRingGeometry";

export interface FocusRingProps {
  /** From useFocusRing(): true while the element has keyboard / switch-access focus. */
  visible: boolean;
  /** Corner radius of the element the ring goes around. Default radius.button. */
  radius?: number;
  placement?: FocusRingPlacement;
  /** What the ring lies on (for "inside": the element's own fill). Default "dark". */
  surface?: FocusRingSurface;
}

/**
 * C09 focus frame drawn over a Pressable: last child, absolutely positioned,
 * takes no touches, hidden from TalkBack, no animation (it appears and goes
 * with the focus). The Pressable must not clip (no overflow: hidden on it).
 */
export function FocusRing({ visible, radius = radiusTokens.button, placement = "outside", surface = "dark" }: FocusRingProps) {
  const { theme } = useTheme();
  const { focus, focusOffset, focusHalo } = theme.borderWidth;
  const layers = useMemo(
    () => focusRingLayers({ focus, focusOffset, focusHalo }, radius, placement),
    [focus, focusOffset, focusHalo, radius, placement],
  );
  if (!visible) return null;
  return (
    <>
      {layers.map((layer) => (
        <View
          key={layer.key}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.layer,
            {
              top: layer.top,
              right: layer.right,
              bottom: layer.bottom,
              left: layer.left,
              borderWidth: layer.borderWidth,
              borderRadius: layer.borderRadius,
              borderColor: focusRingColor(layer, theme.colors, surface),
            },
          ]}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute" },
});
