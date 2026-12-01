import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, router } from "expo-router";
import { View } from "react-native";
import {
  AuthShell,
  FormError,
  makeForgotPasswordSchema,
  useForgotPassword,
  type ForgotPasswordForm,
} from "@/features/auth";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField } from "@/ui";

/**
 * The reset link in the email opens the web page /reset-password?token=…
 * (see docs/features/account.md → Reset password). Handling it in-app needs
 * universal links / app links, which is a later step.
 */
export default function ForgotPasswordScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const forgot = useForgotPassword();
  const schema = useMemo(() => makeForgotPasswordSchema(t), [t]);
  const { control, handleSubmit, formState, getValues } = useForm<ForgotPasswordForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/login"));
  const onSubmit = () => void handleSubmit((f) => forgot.mutate(f.email))();

  if (forgot.isSuccess) {
    return (
      <AuthShell title={t("mobile.auth.checkEmailTitle", "Check your email 📬")} onBack={goBack}>
        <View
          style={{
            flexDirection: "row",
            gap: spacing.md,
            backgroundColor: colors.brandTint,
            borderRadius: radius.lg,
            padding: spacing.lg,
          }}
        >
          <Icon name="mark-email-read" size={24} color={colors.brand} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            {/* The server never says whether the account exists, so show its message as-is. */}
            <AppText>{forgot.data.message}</AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.auth.sentTo", "Sent to {email}", { email: getValues("email").trim().toLowerCase() })}
            </AppText>
          </View>
        </View>

        <AppText variant="caption" tone="muted">
          {t("mobile.auth.resetLinkBrowserHint", "The link opens in your browser. Once you've chosen a new password, come back here and sign in.")}
        </AppText>

        <GradientButton title={t("mobile.auth.backToSignIn", "Back to sign in")} onPress={() => router.replace("/login")} />
        <Button title={t("mobile.auth.sendAgain", "Didn't get it? Send again")} variant="ghost" onPress={() => forgot.reset()} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t("mobile.auth.forgotTitle", "Forgot your password? 🔑")}
      subtitle={t("mobile.auth.forgotSubtitle", "No worries. Enter the email you signed up with and we'll send you a reset link.")}
      onBack={goBack}
    >
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <TextField
            label={t("mobile.auth.email", "Email")}
            placeholder={t("mobile.auth.emailPlaceholder", "you@example.com")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.email?.message}
            leading={<Icon name="mail-outline" size={20} />}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={onSubmit}
          />
        )}
      />

      {forgot.isError ? <FormError message={errorMessage(forgot.error)} /> : null}

      <GradientButton title={t("mobile.auth.sendResetLink", "Send reset link")} loading={forgot.isPending} onPress={onSubmit} />

      <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.xs }}>
        <AppText variant="caption" tone="muted">
          {t("mobile.auth.rememberedIt", "Remembered it?")}
        </AppText>
        <Link href="/login" replace accessibilityRole="link" style={{ paddingVertical: spacing.sm }}>
          <AppText variant="label" tone="brand">
            {t("mobile.auth.signIn", "Sign in")}
          </AppText>
        </Link>
      </View>
    </AuthShell>
  );
}
