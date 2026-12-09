import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import { MIN_PASSWORD } from "../schemas/auth-schemas";

/** "✓ At least 8 characters · Both passwords match": each part turns mint once it's true. */
export function PasswordChecks({ password, confirm }: { password: string; confirm: string }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const longEnough = password.length >= MIN_PASSWORD;
  const match = !!confirm && password === confirm;
  const all = longEnough && match;
  const part = (ok: boolean, text: string) => <AppText style={{ fontSize: 12.5, lineHeight: 17, color: ok ? colors.success : colors.textMuted }}>{text}</AppText>;
  const lenText = t("mobile.auth.checkLength", "At least {min} characters", { min: MIN_PASSWORD });
  const matchText = t("mobile.auth.checkMatch", "Both passwords match");
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${lenText}: ${longEnough ? t("mobile.auth.checkYes", "yes") : t("mobile.auth.checkNo", "not yet")}. ${matchText}: ${match ? t("mobile.auth.checkYes", "yes") : t("mobile.auth.checkNo", "not yet")}.`}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.md + 2, paddingHorizontal: spacing.xs }}
    >
      <Icon name={all ? "check" : "radio-button-unchecked"} size={17} color={all ? colors.success : colors.textSubtle} />
      <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
        {part(longEnough, lenText)}
        {part(all, " · ")}
        {part(match, matchText)}
      </View>
    </View>
  );
}
