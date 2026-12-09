import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { A11Y_GROUP } from "./a11yGroup";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, size, spacing, textStyle } from "@/theme/theme";
import type { BadgeItemProps } from "@/types/components";

import { Icon } from "./Icon";
import { StatusTag } from "./StatusTag";

/**
 * C07: tile 104 wide, at least 128 high at 100 % and 160 at 150 % / 200 %;
 * height by content (a locked tile with a two-line name and condition needs
 * more than 128). The grid row (part C) evens the tiles out to the tallest.
 */
export const BADGE_ITEM_MIN_HEIGHT = 128;
export const BADGE_ITEM_MIN_HEIGHT_LARGE = 160;

/** C07 padding 24 / 10 / 10 (top – room for the slot, sides, bottom). */
const PAD_TOP = 24;
const PAD_SIDE = 10;
const PAD_BOTTOM = 10;

/** C07 slot („dziurka”) 24 × 7, r 4 – horizontal, unlike the C01 size.passSlot. */
const SLOT_WIDTH = 24;
const SLOT_HEIGHT = 7;
const SLOT_RADIUS = 4;

/** C07 „NOWE” tag sticks out over the top-right corner; a ring of the screen colour cuts it out of the laminate. */
const NEW_TAG_OFFSET = -6;
const NEW_TAG_RING = 2;

/**
 * C07 · BadgeItem. Not pressable: one TalkBack stop („text”) with the label
 * from the mapper. Earned = mini laminate pass with a slot; in progress and
 * locked look the same (dashed frame) – E09 draws no progress bar.
 * The parent (grid, part C) sets the width.
 */
function BadgeItemBase({ name, state, detail, isNew, icon, accessibilityLabel, testID }: BadgeItemProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const earned = state === "earned";
  const frameWidth = earned ? 0 : theme.borderWidth.control;

  return (
    <View
      testID={testID}
      {...A11Y_GROUP}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.tile,
        { minHeight: level === 0 ? BADGE_ITEM_MIN_HEIGHT : BADGE_ITEM_MIN_HEIGHT_LARGE },
        earned
          ? { backgroundColor: c.laminate }
          : { borderWidth: frameWidth, borderStyle: "dashed", borderColor: c.border },
        // Keep the content in place: the frame eats into the padding.
        {
          paddingTop: PAD_TOP - frameWidth,
          paddingHorizontal: PAD_SIDE - frameWidth,
          paddingBottom: PAD_BOTTOM - frameWidth,
        },
      ]}
    >
      {earned ? (
        <View style={styles.slotRow}>
          <View style={[styles.slot, { backgroundColor: c.textOnLaminate }]} />
        </View>
      ) : null}
      <Icon name={icon} size={size.icon} color={earned ? c.textOnLaminate : c.textSecondary} />
      <View style={styles.text}>
        <Text
          allowFontScaling={false}
          // "none" makes Android ignore the soft hyphen. "normal" breaks at it with a hyphen
          // („PRZYGO-TOWANY”); the system may also split other long words in the name, but
          // with a hyphen – better than a break mid-word without one.
          android_hyphenationFrequency="normal"
          style={[textStyle("badgeName", level), { color: earned ? c.textOnLaminate : c.textSecondary }]}
        >
          {name}
        </Text>
        <Text
          allowFontScaling={false}
          style={[textStyle("statusMeta", level), { color: earned ? c.textOnLaminateSecondary : c.textPrimary }]}
        >
          {detail}
        </Text>
      </View>
      {earned && isNew ? (
        <View style={[styles.newTag, { borderColor: c.background, backgroundColor: c.background }]}>
          <StatusTag label={strings.badgesScreen.newTag} tone="laminate" fill="solid" />
        </View>
      ) : null}
    </View>
  );
}

export const BadgeItem = memo(BadgeItemBase);

const styles = StyleSheet.create({
  // flexGrow: fills the grid cell, so tiles in one row share the tallest height (S09).
  tile: { flexGrow: 1, borderRadius: radius.pass, justifyContent: "space-between", gap: spacing.s2 },
  slotRow: { position: "absolute", top: (PAD_TOP - SLOT_HEIGHT) / 2, left: 0, right: 0, alignItems: "center" },
  slot: { width: SLOT_WIDTH, height: SLOT_HEIGHT, borderRadius: SLOT_RADIUS },
  text: { gap: spacing.s2 },
  newTag: {
    position: "absolute",
    top: NEW_TAG_OFFSET,
    right: NEW_TAG_OFFSET,
    borderWidth: NEW_TAG_RING,
    borderRadius: radius.tag + NEW_TAG_RING,
  },
});
