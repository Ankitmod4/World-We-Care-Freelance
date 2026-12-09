import { Pressable, TextInput, View, type TextInputProps } from "react-native";
import { useT } from "@/lib/i18n";
import { fonts, hitSlopFor, useTheme } from "@/theme";
import { Icon } from "./Icon";
import { useFieldLook } from "./TextField";

export interface SearchFieldProps extends Omit<TextInputProps, "style"> {
  value: string;
  onChangeText: (text: string) => void;
  /** Spoken label (there is no visible label on a search box). */
  label: string;
}

/** Search box from the designs: glass, rounded 16, search icon, clear button. */
export function SearchField({ value, onChangeText, label, ...rest }: SearchFieldProps) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const look = useFieldLook(false);
  return (
    <View style={[look, { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 50, paddingHorizontal: spacing.lg }]}>
      <Icon name="search" size={19} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        style={{ flex: 1, minWidth: 0, color: colors.text, fontSize: 15, lineHeight: 20, fontFamily: fonts.regular, paddingVertical: spacing.sm }}
        {...rest}
      />
      {value ? (
        <Pressable onPress={() => onChangeText("")} accessibilityRole="button" accessibilityLabel={t("mobile.ui.clearSearch", "Clear search")} hitSlop={hitSlopFor(18)}>
          <Icon name="cancel" size={18} color={colors.textSubtle} />
        </Pressable>
      ) : null}
    </View>
  );
}
