import { useState, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { useTheme } from "@/theme";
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

export function TextField({ label, error, hint, leading, trailing, style, ref, onFocus, onBlur, ...rest }: TextFieldProps) {
  const { colors, radius, spacing, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.brand : colors.border;

  return (
    <View style={{ gap: spacing.xs + spacing.xxs }}>
      <AppText variant="fieldLabel" tone="muted">
        {label}
      </AppText>
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor,
            borderRadius: radius.lg,
            paddingHorizontal: spacing.md,
            gap: spacing.sm,
          },
        ]}
      >
        {leading}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.textSubtle}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, typography.body, { color: colors.text }, style]}
          {...rest}
        />
        {trailing}
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 52, flexDirection: "row", alignItems: "center", borderWidth: 1.5 },
  // minWidth: browsers give inputs a fixed width that would push a two-column row off the screen.
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 0 },
});
