import { useEffect, useRef } from "react";
import { ActivityIndicator } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSession, useVerifyEmailLink } from "@/features/auth";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { pageArea, useTheme } from "@/theme";
import { Button, ColoredPage, GradientButton } from "@/ui";
import { StatusLayout, StatusTile } from "@/ui/StateViews";

const TOKEN_RE = /^[a-f0-9]{64}$/;

/**
 * Opened from the "Confirm your email" link: /verify?token=<64 hex>
 * (worldwecare://verify?token=… or the website URL once app links are set up).
 * Works signed in or out — the link may be opened on another device.
 * The token is single-use, so it is sent exactly once per mount.
 */
export default function VerifyLinkScreen() {
  const { colors } = useTheme();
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

  const signedOut = status === "signedOut";
  const goOn = () => router.replace(signedOut ? "/login" : "/");

  let body;
  if (!valid || verify.isError) {
    body = (
      <StatusLayout
        onBack={goOn}
        art={<StatusTile icon="link-off" />}
        title={t("mobile.auth.linkDidntWorkTitle", "That link didn't work")}
        message={`${verify.isError ? errorMessage(verify.error) : t("mobile.auth.verifyLinkIncomplete", "It looks incomplete. Confirmation links last 24 hours and work once.")} ${
          status === "unverified"
            ? t("mobile.auth.verifyAskFreshLink", "You can ask for a fresh link from the confirm-email screen.")
            : t("mobile.auth.verifySignInToResendHint", "Sign in and we'll offer to send a new one.")
        }`}
      >
        <GradientButton title={signedOut ? t("mobile.auth.logInToResend", "Log in to resend") : t("mobile.auth.backToApp", "Back to the app")} icon="mail-outline" onPress={goOn} />
      </StatusLayout>
    );
  } else if (!verify.isSuccess) {
    body = (
      <StatusLayout
        art={<ActivityIndicator color={colors.accent} size="large" accessibilityLabel={t("mobile.auth.confirmingA11y", "Confirming")} />}
        title={t("mobile.auth.confirmingEmail", "Confirming your email…")}
        message={t("mobile.auth.justASecond", "Just a second.")}
      />
    );
  } else {
    body = (
      <StatusLayout
        art={<StatusTile icon="check" tone="success" />}
        title={t("mobile.auth.emailConfirmedTitle", "Email confirmed")}
        message={
          signedOut
            ? t("mobile.auth.emailConfirmedLogIn", "Thanks, your account is verified. Log in to start sharing with the community.")
            : t("mobile.auth.emailConfirmedOpenAll", "Thanks, your account is verified. Everything in the app is open to you now.")
        }
      >
        <GradientButton title={signedOut ? t("mobile.auth.logIn", "Log in") : t("mobile.auth.letsGo", "Let's go")} onPress={goOn} />
        {signedOut ? <Button title={t("mobile.auth.createDifferentAccount", "Create a different account")} variant="secondary" onPress={() => router.replace("/signup")} /> : null}
      </StatusLayout>
    );
  }
  return <ColoredPage area={pageArea("index")}>{body}</ColoredPage>;
}
