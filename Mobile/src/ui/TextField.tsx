import { useState, type ComponentProps } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
  /** React 19: ref is a normal prop, no forwardRef needed. */
  ref?: ComponentProps<typeof TextInput>["ref"];
}

/**
 * A form field on `glass.strong` (forms must be very readable), with the
 * web's brand focus ring (globals.css: brand border + 4px brand-soft ring).
 */
export function TextField({ label, error, hint, style, ref, onFocus, onBlur, ...rest }: TextFieldProps) {
  const { colors, glass, radius, spacing, typography, reduceTransparency } = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = error ? colors.danger : focused ? colors.brand : reduceTransparency ? colors.borderStrong : glass.edge;

  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <AppText variant="label">{label}</AppText>
      <View
        style={{
          borderRadius: radius.md + 3,
          padding: 3,
          backgroundColor: focused && !error ? colors.brandSoft : "transparent",
        }}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.textSubtle}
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
            typography.body,
            {
              color: colors.text,
              backgroundColor: reduceTransparency ? colors.surface : glass.strong,
              borderColor,
              borderRadius: radius.md,
              paddingHorizontal: spacing.md + 2,
            },
            style,
          ]}
          {...rest}
        />
      </View>
      {error ? (
        <AppText variant="caption" tone="danger">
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
  input: { minHeight: 50, borderWidth: 1 },
});
