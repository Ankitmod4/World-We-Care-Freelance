import { useEffect, useRef } from "react";
import { ActivityIndicator } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useConfirmEmailChangeLink, useSession } from "@/features/auth";
import { errorMessage, queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { pageArea, useTheme } from "@/theme";
import { AppText, Button, ColoredPage } from "@/ui";
import { StatusLayout, StatusTile } from "@/ui/StateViews";

const TOKEN_RE = /^[a-f0-9]{64}$/;

/**
 * Opened from the "Confirm your new email" link: /verify-email-change?token=<64 hex>.
 * Swaps the pending address in. The link lasts an hour and works once,
 * so it is sent exactly once per mount.
 */
export default function VerifyEmailChangeScreen() {
  const { colors } = useTheme();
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
  const doneLabel = signedOut ? t("mobile.auth.logIn", "Log in") : t("mobile.auth.backToSettings", "Back to settings");

  let body;
  if (!valid || confirm.isError) {
    body = (
      <StatusLayout
        onBack={goOn}
        art={<StatusTile icon="link-off" />}
        title={t("mobile.auth.linkDidntWorkTitle", "That link didn't work")}
        message={`${confirm.isError ? errorMessage(confirm.error) : t("mobile.auth.emailChangeLinkIncomplete", "It looks incomplete. Email-change links last an hour and work once.")} ${t("mobile.auth.emailChangeAskNew", "Ask for a new one from Settings → Email.")}`}
      >
        <Button title={doneLabel} variant="aurora" onPress={goOn} />
      </StatusLayout>
    );
  } else if (!confirm.isSuccess) {
    body = (
      <StatusLayout
        art={<ActivityIndicator color={colors.accent} size="large" accessibilityLabel={t("mobile.auth.updatingA11y", "Updating")} />}
        title={t("mobile.auth.updatingEmail", "Updating your email…")}
        message={t("mobile.auth.justASecond", "Just a second.")}
      />
    );
  } else {
    body = (
      <StatusLayout
        art={<StatusTile icon="check" tone="success" />}
        title={t("mobile.auth.emailChangeConfirmed", "Email change confirmed")}
        message={
          <>
            {t("mobile.auth.emailChangeDone", "All set. From now on we'll write to {email}. Your old address no longer works for logging in.")
              .split(/(\{email\})/)
              .map((part, i) =>
                part === "{email}" ? (
                  <AppText key={i} style={{ color: colors.text, fontWeight: "700", fontSize: 14, lineHeight: 18.5 }}>
                    {confirm.data.email}
                  </AppText>
                ) : (
                  part
                ),
              )}
          </>
        }
      >
        <Button title={doneLabel} variant="aurora" onPress={goOn} />
      </StatusLayout>
    );
  }
  return <ColoredPage area={pageArea("index")}>{body}</ColoredPage>;
}
