import { useMemo } from "react";
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "@/ui";
import { passwordStrength } from "../schemas/auth-schemas";

/**
 * Four-segment strength bar with a label and one line of advice, the same
 * meter the website shows under sign up / reset / change password.
 * Renders nothing until the user starts typing.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const strength = useMemo(() => passwordStrength(password, t), [password, t]);
  if (!password) return null;

  const tone = strength.score <= 1 ? colors.danger : strength.score === 2 ? colors.warning : colors.success;
  return (
    <View
      style={{ gap: spacing.xs }}
      accessibilityLiveRegion="polite"
      accessibilityLabel={t("mobile.auth.strengthA11y", "Password strength: {label}. {advice}", {
        label: strength.label,
        advice: strength.advice ?? "",
      })}
    >
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        {[1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: radius.pill,
              backgroundColor: strength.score >= i ? tone : colors.border,
            }}
          />
        ))}
      </View>
      <AppText variant="caption" tone="muted">
        <AppText variant="caption" style={{ color: tone, fontWeight: "600" }}>
          {strength.label}
        </AppText>
        {strength.advice ? ` · ${strength.advice}` : ""}
      </AppText>
    </View>
  );
}
