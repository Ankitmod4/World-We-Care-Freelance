import { useState, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { alpha, fonts, useTheme } from "@/theme";
import { AppText } from "./AppText";

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  /** Shown inside the field, before the text (e.g. an icon). */
  leading?: ReactNode;
  /** Shown inside the field, after the text (e.g. a show-password toggle). */
  trailing?: ReactNode;
  /** React 19: ref is a normal prop, no forwardRef needed. */
  ref?: ComponentProps<typeof TextInput>["ref"];
}

/** Input box from the designs: the small label sits inside the box, above the value. */
export function useFieldLook(focused: boolean, error?: boolean) {
  const { colors, scheme, radius } = useTheme();
  const dark = scheme === "dark";
  return {
    backgroundColor: dark ? "rgba(255,255,255,0.05)" : colors.surface,
    borderColor: error ? colors.danger : focused ? alpha(colors.brand, dark ? "aa" : "99") : dark ? "rgba(255,255,255,0.1)" : colors.border,
    borderRadius: radius.lg + 2,
    borderWidth: 1,
  };
}

export function TextField({ label, error, hint, leading, trailing, style, ref, onFocus, onBlur, multiline, ...rest }: TextFieldProps) {
  const { colors, spacing } = useTheme();
  const [focused, setFocused] = useState(false);
  const look = useFieldLook(focused, !!error);

  return (
    <View style={{ gap: spacing.xs + spacing.xxs }}>
      <View style={[styles.box, look, { paddingHorizontal: spacing.lg, gap: spacing.md, alignItems: multiline ? "flex-start" : "center" }]}>
        {leading ? <View style={multiline ? { paddingTop: spacing.md + 2 } : null}>{leading}</View> : null}
        <View style={{ flex: 1, minWidth: 0, paddingTop: spacing.sm + 1, paddingBottom: multiline ? spacing.sm : 2 }}>
          <AppText variant="fieldLabel" tone="muted" numberOfLines={1} style={{ letterSpacing: 0.3 }}>
            {label}
          </AppText>
          <TextInput
            ref={ref}
            accessibilityLabel={label}
            accessibilityHint={error ?? hint}
            placeholderTextColor={colors.textSubtle}
            multiline={multiline}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[
              styles.input,
              // Hints read lighter than typed text, so an empty field never looks filled in.
              { color: colors.text, minHeight: multiline ? 72 : 30, textAlignVertical: multiline ? "top" : "center" },
              rest.value === "" || (rest.value === undefined && rest.defaultValue === undefined) ? { fontFamily: fonts.regular } : null,
              style,
            ]}
            {...rest}
          />
        </View>
        {trailing}
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite" style={{ paddingHorizontal: spacing.md }}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="muted" style={{ paddingHorizontal: spacing.md }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 54, flexDirection: "row" },
  // minWidth: browsers give inputs a fixed width that would push a two-column row off the screen.
  input: { minWidth: 0, paddingVertical: 2, paddingHorizontal: 0, fontSize: 15, lineHeight: 21, fontFamily: fonts.semibold },
});
