import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText, Icon, useCardLook, type IconName } from "@/ui";

/**
 * Soft-alert banner from the designs ("Two fields need a look.", "That email
 * and password don't match."): card surface, soft-alert outline, small icon.
 * Announced to screen readers.
 */
export function AuthBanner({ message, icon = "verified-user", strong = false }: { message: string; icon?: IconName; strong?: boolean }) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[
        card,
        {
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md + 2,
          minHeight: 47,
          paddingVertical: spacing.md,
          paddingLeft: spacing.lg - 1,
          paddingRight: spacing.lg,
          borderRadius: 22,
          borderWidth: 1.2,
          borderColor: colors.danger,
        },
      ]}
    >
      <Icon name={icon} size={strong ? 19 : 16} color={colors.danger} />
      <AppText style={{ flex: 1, fontSize: 14, lineHeight: 18, color: strong ? colors.danger : colors.text, fontWeight: strong ? "700" : "400" }}>{message}</AppText>
    </View>
  );
}
