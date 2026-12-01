import { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AuthShell, useSession, useVerifyEmailLink } from "@/features/auth";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon } from "@/ui";

const TOKEN_RE = /^[a-f0-9]{64}$/;

/**
 * Opened from the "Confirm your email" link: /verify?token=<64 hex>
 * (worldwecare://verify?token=… or the website URL once app links are set up).
 * Works signed in or out — the link may be opened on another device.
 * The token is single-use, so it is sent exactly once per mount.
 */
export default function VerifyLinkScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const { token = "" } = useLocalSearchParams<{ token?: string }>();
  const clean = token.trim().toLowerCase();
  const valid = TOKEN_RE.test(clean);
  const verify = useVerifyEmailLink();
  const status = useSession((s) => s.status);
  const afterSignIn = useSession((s) => s.afterSignIn);
  const sent = useRef(false);

  useEffect(() => {
    if (!valid || sent.current) return;
    sent.current = true;
    verify.mutate(clean, {
      // Signed in on this device → leave the verify gate right away.
      onSuccess: () => {
        if (status !== "signedOut") void afterSignIn();
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one shot per token
  }, [valid, clean]);

  const goOn = () => router.replace(status === "signedOut" ? "/login" : "/");

  if (!valid || verify.isError) {
    return (
      <AuthShell
        title={t("mobile.auth.linkDidntWorkTitle", "That link didn't work 🔗")}
        subtitle={verify.isError ? errorMessage(verify.error) : t("mobile.auth.verifyLinkIncomplete", "It looks incomplete. Confirmation links last 24 hours and work once.")}
        onBack={goOn}
      >
        <AppText tone="muted">
          {status === "unverified"
            ? t("mobile.auth.verifyAskFreshLink", "You can ask for a fresh link from the confirm-email screen.")
            : t("mobile.auth.verifySignInToResendHint", "Sign in and we'll offer to send a new one.")}
        </AppText>
        <GradientButton title={status === "signedOut" ? t("mobile.auth.signInToResend", "Sign in to resend") : t("mobile.auth.backToApp", "Back to the app")} icon="mail-outline" onPress={goOn} />
      </AuthShell>
    );
  }

  if (!verify.isSuccess) {
    return (
      <AuthShell title={t("mobile.auth.confirmingEmail", "Confirming your email…")} subtitle={t("mobile.auth.justASecond", "Just a second.")}>
        <View style={{ alignItems: "center", paddingVertical: spacing.xl }} accessibilityLabel={t("mobile.auth.confirmingA11y", "Confirming")} accessibilityRole="progressbar">
          <ActivityIndicator color={colors.brand} size="large" />
        </View>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("mobile.auth.emailConfirmedTitle", "Email confirmed 🎉")} subtitle={t("mobile.auth.emailConfirmedSubtitle", "Thanks — your account is verified.")}>
      <View style={{ flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.successSoft }}>
        <Icon name="mark-email-read" size={24} color={colors.success} />
        <AppText style={{ flex: 1 }}>
          {status === "signedOut"
            ? t("mobile.auth.emailConfirmedSignIn", "Sign in to start sharing with the community.")
            : t("mobile.auth.emailConfirmedOpen", "Everything in the app is open to you now.")}
        </AppText>
      </View>
      <GradientButton title={status === "signedOut" ? t("mobile.auth.signIn", "Sign in") : t("mobile.auth.letsGo", "Let's go")} onPress={goOn} />
      {status === "signedOut" ? <Button title={t("mobile.auth.createDifferentAccount", "Create a different account")} variant="ghost" onPress={() => router.replace("/signup")} /> : null}
    </AuthShell>
  );
}
