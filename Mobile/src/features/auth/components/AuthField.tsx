import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, TextInput, View, type TextInputProps } from "react-native";
import { useT } from "@/lib/i18n";
import { fonts, useTheme } from "@/theme";
import { AppText, Icon, useFieldLook, type IconName } from "@/ui";

export interface AuthFieldProps extends TextInputProps {
  label: string;
  /** Line icon on the left (envelope, lock, person). */
  icon?: IconName;
  /** Message under the field; also turns the border soft-alert. */
  error?: string;
  /** Soft-alert border without a message (wrong email + password together). */
  invalid?: boolean;
  hint?: string;
  /** Adds the show / hide eye on password fields. */
  revealable?: boolean;
  trailing?: ReactNode;
  ref?: ComponentProps<typeof TextInput>["ref"];
}

/**
 * Sign-in form field from the designs: 52 high, line icon on the left, the
 * small label inside the box above the value.
 */
export function AuthField({ label, icon, error, invalid, hint, revealable, trailing, secureTextEntry, style, ref, onFocus, onBlur, ...rest }: AuthFieldProps) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  const look = useFieldLook(focused, !!error || !!invalid);

  const eye = revealable ? (
    <Pressable
      onPress={() => setShown((v) => !v)}
      accessibilityRole="button"
      accessibilityLabel={shown ? t("mobile.auth.hidePassword", "Hide password") : t("mobile.auth.showPassword", "Show password")}
      hitSlop={spacing.md}
      style={{ padding: spacing.xs }}
    >
      <Icon name={shown ? "visibility-off" : "visibility"} size={19} color={colors.textSubtle} />
    </Pressable>
  ) : null;

  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <View style={[look, { minHeight: 53, flexDirection: "row", alignItems: "center", paddingLeft: spacing.md + 3, paddingRight: spacing.md + 2, gap: spacing.md - 1, borderWidth: error || invalid ? 1.2 : 1 }]}>
        {icon ? <Icon name={icon} size={18} color={colors.textMuted} /> : null}
        <View style={{ flex: 1, minWidth: 0, paddingTop: spacing.sm, paddingBottom: 3 }}>
          <AppText tone="muted" numberOfLines={1} style={{ fontSize: 10.5, lineHeight: 14, fontWeight: "500", letterSpacing: 0.4 }}>
            {label}
          </AppText>
          <TextInput
            ref={ref}
            accessibilityLabel={label}
            accessibilityHint={error ?? hint}
            placeholderTextColor={colors.textMuted}
            secureTextEntry={secureTextEntry && !shown}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[{ minWidth: 0, minHeight: 26, paddingVertical: 1, paddingHorizontal: 0, fontSize: 14.5, lineHeight: 21, letterSpacing: -0.1, fontFamily: fonts.semibold, color: colors.text }, style]}
            {...rest}
          />
        </View>
        {eye}
        {trailing}
      </View>
      {error ? (
        <AppText tone="danger" accessibilityLiveRegion="polite" style={{ paddingHorizontal: spacing.sm - 2, fontSize: 12, lineHeight: 16 }}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText tone="muted" style={{ paddingHorizontal: spacing.sm - 2, fontSize: 12.5, lineHeight: 17 }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}
