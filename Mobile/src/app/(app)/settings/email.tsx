import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable, View } from "react-native";
import { FormError, makeEmailChangeSchema, type EmailChangeForm } from "@/features/auth";
import { useCancelEmailChange, useChangeEmail, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, GradientButton, Icon, LoadingView, Page, TextField, toast } from "@/ui";

export default function ChangeEmailScreen() {
  const { spacing } = useTheme();
  const statusText = useStatusColors().text;
  const t = useT();
  const schema = useMemo(() => makeEmailChangeSchema(t), [t]);
  const a = useArea("profile");
  const settings = useSettings();
  const change = useChangeEmail();
  const cancel = useCancelEmailChange();
  const [showPassword, setShowPassword] = useState(false);
  const { control, handleSubmit, formState, reset } = useForm<EmailChangeForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", currentPassword: "" },
  });

  const s = settings.data?.settings;

  const submit = handleSubmit((f) =>
    change.mutate(
      { email: f.email.trim().toLowerCase(), currentPassword: f.currentPassword },
      {
        onSuccess: (r) => {
          reset();
          toast(t("mobile.settings.emailCheckLink", "Check {email} for a link 📬", { email: r.pendingEmail }), "success");
        },
      },
    ),
  );

  const onCancel = async () => {
    if (!(await confirmAction({
        title: t("mobile.settings.emailCancelConfirmTitle", "Cancel the email change?"),
        message: t("mobile.settings.emailCancelConfirmMessage", "The link we sent stops working."),
        confirmText: t("mobile.settings.emailCancelChange", "Cancel change"),
        cancelText: t("mobile.settings.emailKeepChange", "Keep it"),
      }))) return;
    cancel.mutate(undefined, { onSuccess: () => toast(t("mobile.settings.emailChangeCancelled", "Email change cancelled."), "success"), onError: (e) => toast(errorMessage(e), "error") });
  };

  return (
    <Page area="profile" title={t("mobile.settings.emailTitle", "Email ✉️")} subtitle={t("mobile.settings.emailSubtitle", "Where we send links and receipts.")}>
      {settings.isError && !s ? (
        <ErrorView error={settings.error} onRetry={() => settings.refetch()} />
      ) : !s ? (
        <LoadingView />
      ) : (
        <>
          <Card padding={spacing.lg}>
            <AppText variant="micro" tone="muted" style={{ textTransform: "uppercase" }}>
              {t("mobile.settings.currentEmail", "Current email")}
            </AppText>
            <AppText variant="cardTitle">{s.email}</AppText>
            {s.pendingEmail ? (
              <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: 14, backgroundColor: alpha(statusColors.warning, "1A") }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Icon name="hourglass-top" size={18} color={statusText.warning} />
                  <AppText style={{ flex: 1, fontWeight: "600" }}>{t("mobile.settings.emailWaiting", "Waiting for you to confirm {email}", { email: s.pendingEmail })}</AppText>
                </View>
                <AppText variant="caption" tone="muted">
                  {t("mobile.settings.emailWaitingHint", "Open the link we sent to the new address (it lasts 1 hour; it opens in your browser). Until then, keep using {email}.", { email: s.email })}
                </AppText>
                <Button title={t("mobile.settings.emailCancelChange", "Cancel change")} variant="ghost" size="sm" color={statusColors.danger} loading={cancel.isPending} onPress={() => void onCancel()} style={{ alignSelf: "flex-start" }} />
              </View>
            ) : null}
          </Card>

          <Card padding={spacing.lg}>
            <AppText variant="cardTitle">{t("mobile.settings.emailChangeHeading", "Change your email")}</AppText>
            <Controller
              control={control}
              name="email"
              render={({ field }) => (
                <TextField
                  label={t("mobile.settings.newEmail", "New email")}
                  placeholder={t("mobile.auth.emailPlaceholder", "you@example.com")}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={formState.errors.email?.message}
                  leading={<Icon name="mail-outline" size={20} />}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                />
              )}
            />
            <Controller
              control={control}
              name="currentPassword"
              render={({ field }) => (
                <TextField
                  label={t("mobile.settings.currentPassword", "Current password")}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={formState.errors.currentPassword?.message}
                  leading={<Icon name="lock-outline" size={20} />}
                  trailing={
                    <Pressable onPress={() => setShowPassword((v) => !v)} accessibilityRole="button" accessibilityLabel={showPassword ? t("mobile.auth.hidePassword", "Hide password") : t("mobile.auth.showPassword", "Show password")} hitSlop={spacing.md} style={{ padding: spacing.xs }}>
                      <Icon name={showPassword ? "visibility-off" : "visibility"} size={20} />
                    </Pressable>
                  }
                  secureTextEntry={!showPassword}
                  autoComplete="current-password"
                />
              )}
            />
            {change.isError ? <FormError message={errorMessage(change.error)} /> : null}
            <GradientButton title={t("mobile.settings.sendConfirmLink", "Send confirmation link")} loadingTitle={t("mobile.settings.sending", "Sending…")} loading={change.isPending} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
          </Card>
        </>
      )}
    </Page>
  );
}
