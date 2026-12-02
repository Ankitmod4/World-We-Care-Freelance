import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable, View } from "react-native";
import {
  AuthShell,
  makeEmailChangeSchema,
  FormError,
  usePendingEmail,
  useResendVerification,
  useSession,
  useVerificationPolling,
  type EmailChangeForm,
} from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField, toast } from "@/ui";

/** Seconds left from a 429 like "Please wait 23s before requesting another email." */
function cooldownFrom(e: unknown): number {
  if (!isApiError(e) || e.status !== 429) return 0;
  const m = e.message.match(/(\d+)\s*s/);
  return m?.[1] ? Number(m[1]) : 30;
}

/**
 * Signed in, email not confirmed. The backend blocks most APIs (403) until
 * then; the link opens in a browser, and we notice on our own (polling every
 * 15 s and when the app comes back to the foreground).
 */
export default function VerifyEmailScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const schema = useMemo(() => makeEmailChangeSchema(t), [t]);
  const resend = useResendVerification();
  const pending = usePendingEmail();
  const afterSignIn = useSession((s) => s.afterSignIn);
  const signOut = useSession((s) => s.signOut);
  const knownEmail = useSession((s) => s.unverifiedEmail);
  const [cooldown, setCooldown] = useState(0);
  const [fixing, setFixing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [fixedTo, setFixedTo] = useState<string | null>(null);
  const sentTo = fixedTo ?? knownEmail;
  const { control, handleSubmit, formState, reset } = useForm<EmailChangeForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", currentPassword: "" },
  });

  useVerificationPolling(true);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const onResend = () =>
    resend.mutate(undefined, {
      onSuccess: (r) => {
        if ("alreadyVerified" in r) void afterSignIn();
        else {
          setCooldown(30);
          toast(t("mobile.auth.resentToast", "Sent — check your inbox 📬"), "success");
        }
      },
      onError: (e) => {
        const wait = cooldownFrom(e);
        if (wait) setCooldown(wait);
        else toast(errorMessage(e), "error");
      },
    });

  const onCheck = async () => {
    setChecking(true);
    const status = await afterSignIn();
    setChecking(false);
    if (status === "unverified") toast(t("mobile.auth.notConfirmedYet", "Not confirmed yet — open the link in the email first."), "info");
  };

  const onFix = handleSubmit((f) =>
    pending.mutate(f, {
      onSuccess: (r) => {
        setFixedTo(r.pendingEmail);
        setFixing(false);
        reset();
        setCooldown(30);
        toast(t("mobile.auth.newLinkSentToast", "New link sent to {email} 📬", { email: r.pendingEmail }), "success");
      },
    }),
  );

  return (
    <AuthShell title={t("mobile.auth.checkInboxTitle", "Check your inbox 📬")}
      subtitle={t("mobile.auth.checkInboxSubtitle", "We sent you a link to confirm your email. Open it on any device — we'll notice on our own.")}>
      <View style={{ flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.brandTint }}>
        <Icon name="mark-email-unread" size={26} color={colors.brand} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText style={{ fontWeight: "600" }}>{sentTo ? t("mobile.auth.weSentLinkTo", "We sent a link to {email}", { email: sentTo }) : t("mobile.auth.lookForEmail", "Look for an email from World We Care")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.auth.linkLastsHint", "The link lasts 24 hours. Can't see it? Check spam or promotions.")}
          </AppText>
        </View>
      </View>

      <GradientButton title={t("mobile.auth.iveConfirmed", "I've confirmed it")} loadingTitle={t("mobile.auth.checking", "Checking…")} loading={checking} icon="check" onPress={() => void onCheck()} />
      <Button
        title={cooldown > 0 ? t("mobile.auth.resendIn", "Resend in {seconds}s", { seconds: cooldown }) : t("mobile.auth.resendEmail", "Resend the email")}
        icon="refresh"
        variant="secondary"
        loading={resend.isPending}
        disabled={cooldown > 0}
        onPress={onResend}
      />

      {fixing ? (
        <View style={{ gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }}>
          <AppText variant="cardTitle">{t("mobile.auth.useDifferentEmail", "Use a different email")}</AppText>
          <Controller
            control={control}
            name="email"
            render={({ field }) => (
              <TextField
                label={t("mobile.auth.correctEmail", "Correct email")}
                placeholder={t("mobile.auth.emailPlaceholder", "you@example.com")}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={formState.errors.email?.message}
                leading={<Icon name="mail-outline" size={20} />}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            )}
          />
          <Controller
            control={control}
            name="currentPassword"
            render={({ field }) => (
              <TextField
                label={t("mobile.auth.yourPassword", "Your password")}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={formState.errors.currentPassword?.message}
                leading={<Icon name="lock-outline" size={20} />}
                secureTextEntry
              />
            )}
          />
          {pending.isError ? <FormError message={errorMessage(pending.error)} /> : null}
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button title={t("mobile.common.cancel", "Cancel")} variant="secondary" onPress={() => setFixing(false)} style={{ flex: 1 }} />
            <GradientButton title={t("mobile.auth.sendNewLinkShort", "Send new link")} loadingTitle={t("mobile.auth.sending", "Sending…")} loading={pending.isPending} onPress={() => void onFix()} style={{ flex: 2 }} />
          </View>
        </View>
      ) : (
        <Pressable
          onPress={() => setFixing(true)}
          accessibilityRole="button"
          style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md }}
        >
          <AppText variant="label" tone="brand">
            {t("mobile.auth.wrongEmail", "Wrong email address?")}
          </AppText>
        </Pressable>
      )}

      <Button title={t("mobile.settings.signOut", "Sign out")} variant="ghost" color={colors.textMuted} onPress={() => void signOut()} />
    </AuthShell>
  );
}
