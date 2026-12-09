import { useMemo } from "react";
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "@/ui";
import { passwordStrength } from "../schemas/auth-schemas";

/**
 * Strength bar from the designs: one rounded bar that fills as the password
 * gets stronger (soft alert → amber → mint), the word on the right, and one
 * line of advice under it. Same rules as the website meter. Renders nothing
 * until the user starts typing.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { colors, spacing, scheme, gold } = useTheme();
  const t = useT();
  const strength = useMemo(() => passwordStrength(password, t), [password, t]);
  if (!password) return null;

  const tone = strength.score <= 1 ? colors.danger : strength.score === 2 ? colors.warning : colors.success;
  // The design fills most of the bar at "Strong"; never fully empty once typing.
  const fill = [0.12, 0.3, 0.55, 0.75, 0.85][strength.score] ?? 0.12;
  return (
    <View
      style={{ gap: spacing.xs }}
      accessibilityLiveRegion="polite"
      accessible
      accessibilityLabel={t("mobile.auth.strengthA11y", "Password strength: {label}. {advice}", {
        label: strength.label,
        advice: strength.advice ?? "",
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg + 2 }}>
        <View style={{ flex: 1, height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : "#e7e3f1" }}>
          <View style={{ width: `${fill * 100}%`, height: "100%", borderRadius: 4, backgroundColor: tone }} />
        </View>
        <AppText style={{ fontSize: 12, lineHeight: 16, color: strength.score >= 3 ? gold : tone }}>{strength.label}</AppText>
      </View>
      {strength.advice ? (
        <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16 }}>
          {strength.advice}
        </AppText>
      ) : null}
    </View>
  );
}
