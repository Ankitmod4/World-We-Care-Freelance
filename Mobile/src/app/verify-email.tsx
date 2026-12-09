import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable, View } from "react-native";
import {
  AuthField,
  canOpenMail,
  makeEmailChangeSchema,
  FormError,
  openMail,
  usePendingEmail,
  useResendVerification,
  useSession,
  useVerificationPolling,
  type EmailChangeForm,
} from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { pageArea, useTheme } from "@/theme";
import { AppText, Button, ColoredPage, GradientButton, toast, useCardLook } from "@/ui";
import { StatusLayout, StatusTile } from "@/ui/StateViews";

/** Seconds left from a 429 like "Please wait 23s before requesting another email." */
function cooldownFrom(e: unknown): number {
  if (!isApiError(e) || e.status !== 429) return 0;
  const m = e.message.match(/(\d+)\s*s/);
  return m?.[1] ? Number(m[1]) : 30;
}

/** 42 → "0:42". */
function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * "Check your email": signed in, email not confirmed. The backend blocks most
 * APIs (403) until then; the link opens in a browser, and we notice on our
 * own (polling every 15 s and when the app comes back to the foreground).
 */
export default function VerifyEmailScreen() {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const card = useCardLook();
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
  const mailApp = canOpenMail(sentTo);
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
          toast(t("mobile.auth.resentToast", "Sent — check your inbox"), "success");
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
        toast(t("mobile.auth.newLinkSentToast", "New link sent to {email}", { email: r.pendingEmail }), "success");
      },
    }),
  );

  const link = (label: string, onPress: () => void, color: string = gold) => (
    <AppText onPress={onPress} accessibilityRole="button" style={{ fontSize: 13, lineHeight: 18, color }}>
      {label}
    </AppText>
  );

  const message = sentTo ? (
    <>
      {t("mobile.auth.sentLinkTo", "We sent a link to {email}. Tap it to finish joining.")
        .split(/(\{email\})/)
        .map((part, i) =>
          part === "{email}" ? (
            <AppText key={i} style={{ color: colors.text, fontWeight: "700", fontSize: 14, lineHeight: 18.5 }}>
              {sentTo}
            </AppText>
          ) : (
            part
          ),
        )}
    </>
  ) : (
    t("mobile.auth.lookForEmailJoin", "Look for an email from World We Care. Tap the link in it to finish joining.")
  );

  const resendButton = (
    <Button
      title={cooldown > 0 ? t("mobile.auth.resendLinkIn", "Resend link in {time}", { time: clock(cooldown) }) : t("mobile.auth.resendLink", "Resend link")}
      variant="secondary"
      loading={resend.isPending}
      disabled={cooldown > 0}
      onPress={onResend}
    />
  );

  return (
    <ColoredPage area={pageArea("index")}>
      <StatusLayout
        art={<StatusTile icon="mail-outline" />}
        title={t("mobile.auth.checkEmailTitle", "Check your email")}
        message={message}
        footer={
          <>
            <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18 }}>
              {t("mobile.auth.lookInSpam", "Nothing yet? Look in spam or promotions.")}
              {fixing ? null : (
                <>
                  {"\n"}
                  {t("mobile.auth.wrongAddress", "Wrong address?")} {link(t("mobile.auth.changeIt", "Change it"), () => setFixing(true))}
                </>
              )}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: spacing.xl, marginTop: spacing.md }}>
              {mailApp ? (
                <Pressable onPress={() => void onCheck()} disabled={checking} accessibilityRole="button" hitSlop={spacing.sm} style={{ paddingVertical: spacing.sm }}>
                  <AppText style={{ fontSize: 13, lineHeight: 18, color: gold }}>
                    {checking ? t("mobile.auth.checking", "Checking…") : t("mobile.auth.iveConfirmed", "I've confirmed it")}
                  </AppText>
                </Pressable>
              ) : null}
              <Pressable onPress={() => void signOut()} accessibilityRole="button" hitSlop={spacing.sm} style={{ paddingVertical: spacing.sm }}>
                <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                  {t("mobile.auth.logOut", "Log out")}
                </AppText>
              </Pressable>
            </View>
          </>
        }
      >
        {mailApp ? (
          <Button title={t("mobile.auth.openEmailApp", "Open email app")} icon="mail-outline" onPress={() => void openMail(sentTo)} />
        ) : (
          <GradientButton title={t("mobile.auth.iveConfirmed", "I've confirmed it")} loadingTitle={t("mobile.auth.checking", "Checking…")} loading={checking} icon="check" onPress={() => void onCheck()} />
        )}
        {resendButton}

        {fixing ? (
          <View style={[card, { gap: spacing.md - 1, padding: spacing.lg, borderRadius: 22, marginTop: spacing.xs }]}>
            <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{t("mobile.auth.useDifferentEmail", "Use a different email")}</AppText>
            <Controller
              control={control}
              name="email"
              render={({ field }) => (
                <AuthField
                  label={t("mobile.auth.correctEmail", "Correct email")}
                  icon="mail-outline"
                  placeholder={t("mobile.auth.emailPlaceholder", "you@example.com")}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={formState.errors.email?.message}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              )}
            />
            <Controller
              control={control}
              name="currentPassword"
              render={({ field }) => (
                <AuthField
                  label={t("mobile.auth.yourPassword", "Your password")}
                  icon="lock-outline"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={formState.errors.currentPassword?.message}
                  revealable
                  secureTextEntry
                />
              )}
            />
            {pending.isError ? <FormError message={errorMessage(pending.error)} /> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button title={t("mobile.common.cancel", "Cancel")} variant="secondary" onPress={() => setFixing(false)} style={{ flexGrow: 1, flexBasis: 100 }} />
              <GradientButton title={t("mobile.auth.sendNewLinkShort", "Send new link")} loadingTitle={t("mobile.auth.sending", "Sending…")} loading={pending.isPending} onPress={() => void onFix()} style={{ flexGrow: 2, flexBasis: 160 }} />
            </View>
          </View>
        ) : null}
      </StatusLayout>
    </ColoredPage>
  );
}
