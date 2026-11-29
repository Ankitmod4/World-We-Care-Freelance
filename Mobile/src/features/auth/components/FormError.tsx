import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";

/** Server error shown above a form's submit button. Announced to screen readers. */
export function FormError({ message }: { message: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        backgroundColor: colors.dangerSoft,
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <Icon name="error-outline" size={18} color={colors.dangerInk} />
      <AppText variant="caption" style={{ flex: 1, color: colors.dangerInk }}>
        {message}
      </AppText>
    </View>
  );
}
