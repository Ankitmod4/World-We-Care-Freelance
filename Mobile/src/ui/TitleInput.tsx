import { TextInput, View, type TextInputProps } from "react-native";
import { fonts, useTheme } from "@/theme";
import { AppText } from "./AppText";

/** Big borderless input for the important text: title 22 bold with one bottom border (Design.md §10). */
export function TitleInput({ label, error, color, ...rest }: TextInputProps & { label: string; error?: string; color?: string }) {
  const { colors, spacing } = useTheme();
  void color;
  return (
    <View style={{ gap: spacing.xs }}>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSubtle}
        multiline
        style={{
          fontSize: 24,
          lineHeight: 30,
          fontFamily: fonts.display,
          color: colors.text,
          paddingVertical: spacing.sm,
          borderBottomWidth: 1,
          borderBottomColor: error ? colors.danger : colors.borderStrong,
        }}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" tone="danger">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

/** Lede / summary: italic, muted, with a 3px coloured bar on its left (Design.md §10). */
export function LedeInput({ label, color, ...rest }: TextInputProps & { label: string; color?: string }) {
  const { colors, spacing } = useTheme();
  void color;
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: colors.accent, paddingLeft: spacing.md }}>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSubtle}
        multiline
        style={{ fontSize: 18, lineHeight: 26, fontFamily: fonts.displayItalic, color: colors.textMuted, minHeight: 50, textAlignVertical: "top" }}
        {...rest}
      />
    </View>
  );
}
