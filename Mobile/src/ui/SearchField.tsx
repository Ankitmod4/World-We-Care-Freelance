import { Pressable, TextInput, View, type TextInputProps } from "react-native";
import { useT } from "@/lib/i18n";
import { hitSlopFor, useTheme } from "@/theme";
import { Icon } from "./Icon";

export interface SearchFieldProps extends Omit<TextInputProps, "style"> {
  value: string;
  onChangeText: (text: string) => void;
  /** Spoken label (there is no visible label on a search pill). */
  label: string;
}

/** Pill search input with a search icon and a clear button (Design.md §4 controls). */
export function SearchField({ value, onChangeText, label, ...rest }: SearchFieldProps) {
  const { colors, spacing, radius, typography } = useTheme();
  const t = useT();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        minHeight: 46,
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <Icon name="search" size={20} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={label}
        placeholderTextColor={colors.textSubtle}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        style={[typography.body, { flex: 1, minWidth: 0, color: colors.text, paddingVertical: spacing.sm }]}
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
