import { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AuthShell, useConfirmEmailChangeLink, useSession } from "@/features/auth";
import { errorMessage, queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, GradientButton, Icon } from "@/ui";

const TOKEN_RE = /^[a-f0-9]{64}$/;

/**
 * Opened from the "Confirm your new email" link: /verify-email-change?token=<64 hex>.
 * Swaps the pending address in. The link lasts an hour and works once,
 * so it is sent exactly once per mount.
 */
export default function VerifyEmailChangeScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const { token = "" } = useLocalSearchParams<{ token?: string }>();
  const clean = token.trim().toLowerCase();
  const valid = TOKEN_RE.test(clean);
  const confirm = useConfirmEmailChangeLink();
  const status = useSession((s) => s.status);
  const refresh = useSession((s) => s.refresh);
  const sent = useRef(false);

  useEffect(() => {
    if (!valid || sent.current) return;
    sent.current = true;
    confirm.mutate(clean, {
      onSuccess: () => {
        // Settings and the profile show the address — reload them.
        void queryClient.invalidateQueries();
        if (status !== "signedOut") void refresh();
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one shot per token
  }, [valid, clean]);

  const signedOut = status === "signedOut";
  const goOn = () => router.replace(signedOut ? "/login" : "/settings");

  if (!valid || confirm.isError) {
    return (
      <AuthShell
        title={t("mobile.auth.linkDidntWorkTitle", "That link didn't work 🔗")}
        subtitle={confirm.isError ? errorMessage(confirm.error) : t("mobile.auth.emailChangeLinkIncomplete", "It looks incomplete. Email-change links last an hour and work once.")}
        onBack={goOn}
      >
        <AppText tone="muted">{t("mobile.auth.emailChangeAskNew", "Ask for a new one from Settings → Email.")}</AppText>
        <GradientButton title={signedOut ? t("mobile.auth.signIn", "Sign in") : t("mobile.auth.backToSettings", "Back to settings")} onPress={goOn} />
      </AuthShell>
    );
  }

  if (!confirm.isSuccess) {
    return (
      <AuthShell title={t("mobile.auth.updatingEmail", "Updating your email…")} subtitle={t("mobile.auth.justASecond", "Just a second.")}>
        <View style={{ alignItems: "center", paddingVertical: spacing.xl }} accessibilityLabel={t("mobile.auth.updatingA11y", "Updating")} accessibilityRole="progressbar">
          <ActivityIndicator color={colors.brand} size="large" />
        </View>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("mobile.auth.emailUpdatedTitle", "Email updated ✉️")} subtitle={t("mobile.auth.emailUpdatedSubtitle", "Use the new address from now on.")}>
      <View style={{ flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.successSoft }}>
        <Icon name="mark-email-read" size={24} color={colors.success} />
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <AppText variant="label">{confirm.data.email}</AppText>
          <AppText tone="muted" variant="caption">
            {t("mobile.auth.emailUpdatedVerified", "It's already verified — you confirmed it by opening this link.")}
          </AppText>
        </View>
      </View>
      <GradientButton title={signedOut ? t("mobile.auth.signIn", "Sign in") : t("mobile.auth.backToSettings", "Back to settings")} onPress={goOn} />
    </AuthShell>
  );
}
