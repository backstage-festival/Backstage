import { useCallback, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, size, spacing, textStyle } from "@/theme/theme";

import { fieldFrame } from "./focusRingGeometry";
import { IconButton } from "./IconButton";

const INPUT_PAD = spacing.s3;

export interface ComposerProps {
  /** Resolves false when the store rolled the message back – the text comes back. */
  onSend: (body: string) => Promise<boolean>;
}

/**
 * S06 · Composer – text field + accent send button. Empty text disables the
 * button; any other validation is the use case's job.
 */
export function Composer({ onSend }: ComposerProps) {
  const { theme, level } = useTheme();
  const c = theme.colors;
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const onFocus = useCallback(() => setFocused(true), []);
  const onBlur = useCallback(() => setFocused(false), []);
  const canSend = text.trim().length > 0;
  // E01 / S01 field frame: light colors.focus frame while typing; padding keeps the text in place.
  const frame = fieldFrame({ focused, error: false }, c, theme.borderWidth);

  const send = useCallback(() => {
    const body = text;
    if (body.trim().length === 0) return;
    setText(""); // optimistic: the bubble is already in the list
    void onSend(body).then((sent) => {
      if (!sent) setText((current) => (current.length === 0 ? body : current));
    });
  }, [text, onSend]);

  return (
    <View style={[styles.row, { borderTopColor: c.divider, borderTopWidth: theme.borderWidth.hairline }]}>
      <TextInput
        value={text}
        onChangeText={setText}
        onFocus={onFocus}
        onBlur={onBlur}
        placeholder={strings.crewScreen.placeholder}
        placeholderTextColor={c.textSecondary}
        accessibilityLabel={strings.crewScreen.a11y.input}
        allowFontScaling={false}
        multiline
        style={[
          styles.input,
          textStyle("input", level),
          {
            minHeight: size.input,
            color: c.textPrimary,
            borderColor: frame.borderColor,
            borderWidth: frame.borderWidth,
            paddingHorizontal: INPUT_PAD - frame.extra,
            paddingVertical: INPUT_PAD - frame.extra,
          },
        ]}
      />
      <IconButton
        icon="arrowRight"
        emphasis={canSend ? "accent" : undefined}
        accessibilityLabel={strings.crewScreen.a11y.send}
        accessibilityHint={canSend ? strings.crewScreen.a11y.sendHint : strings.crewScreen.a11y.sendDisabled}
        surface="dark"
        disabled={!canSend}
        onPress={send}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.s2,
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.s2,
  },
  input: {
    flex: 1,
    borderRadius: radius.button,
    textAlignVertical: "top",
  },
});
