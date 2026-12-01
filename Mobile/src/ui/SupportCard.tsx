import { Linking, Pressable, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

/**
 * The crisis / support card. NEVER glass: it is always solid and
 * high-contrast, because the person reading it may be in a bad place.
 *
 * The copy is the web's, word for word (support-card.tsx). The 988 number
 * is deliberately a literal, not a translatable string: the one line on
 * the site that must not be able to drift.
 */
const NUMBER = "988";

export function SupportCard({ compact }: { compact?: boolean }) {
  const { colors, radius, spacing } = useTheme();

  if (compact) {
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityHint="Calls the 988 Suicide & Crisis Lifeline"
        onPress={() => void Linking.openURL(`tel:${NUMBER}`)}
        style={{
          backgroundColor: colors.brandTint,
          borderLeftWidth: 3,
          borderLeftColor: colors.brand,
          borderRadius: radius.md,
          padding: spacing.md,
          gap: 2,
        }}
      >
        <AppText variant="bodySmall" style={{ fontWeight: "600" }}>
          If today is heavy, you don't have to carry it by yourself.
        </AppText>
        <AppText variant="caption" tone="muted">
          {`US · call or text ${NUMBER} — free, confidential, 24/7.`}
        </AppText>
      </Pressable>
    );
  }

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          backgroundColor: colors.brandTint,
          borderLeftWidth: 3,
          borderLeftColor: colors.brand,
          padding: spacing.lg,
          gap: 4,
        }}
      >
        <AppText variant="eyebrow" tone="brandInk">
          You're not alone
        </AppText>
        <AppText variant="bodySmall">If today is heavy, you don't have to carry it by yourself.</AppText>
      </View>
      <Pressable
        accessibilityRole="link"
        accessibilityHint="Calls the 988 Suicide & Crisis Lifeline"
        onPress={() => void Linking.openURL(`tel:${NUMBER}`)}
        style={{ padding: spacing.lg, gap: 4, backgroundColor: colors.surfaceMuted }}
      >
        <AppText variant="label">{`US · ${NUMBER} Suicide & Crisis Lifeline`}</AppText>
        <AppText variant="caption" tone="muted">
          {`Call or text ${NUMBER} — free, confidential, 24/7.`}
        </AppText>
        <AppText variant="caption" tone="muted">
          If you're in immediate danger, call your local emergency number.
        </AppText>
      </Pressable>
    </View>
  );
}
