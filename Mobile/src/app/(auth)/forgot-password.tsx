import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { AuthField, AuthLinkLine, AuthShell, FormError, makeForgotPasswordSchema, useForgotPassword, type ForgotPasswordForm } from "@/features/auth";
import { StatusLayout, StatusTile } from "@/ui/StateViews";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { pageArea, useTheme } from "@/theme";
import { AppText, Button, ColoredPage, GradientButton } from "@/ui";

/**
 * The reset link in the email opens /reset-password?token=… (the web page,
 * or this app once app links are set up; see docs/features/account.md).
 */
export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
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
    const email = getValues("email").trim().toLowerCase();
    return (
      <ColoredPage area={pageArea("index")}>
        <StatusLayout
          onBack={goBack}
          art={<StatusTile icon="mail-outline" />}
          title={t("mobile.auth.checkEmailTitle", "Check your email")}
          message={
            <>
              {/* The server never says whether the account exists, so this only says where it was sent. */}
              {t("mobile.auth.resetSentTo", "If there's an account for {email}, we sent it a link to choose a new password.")
                .split(/(\{email\})/)
                .map((part, i) =>
                  part === "{email}" ? (
                    <AppText key={i} style={{ color: colors.text, fontWeight: "700", fontSize: 14, lineHeight: 18.5 }}>
                      {email}
                    </AppText>
                  ) : (
                    part
                  ),
                )}
            </>
          }
          footer={
            <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18 }}>
              {t("mobile.auth.resetLinkHint", "Nothing yet? Look in spam or promotions. The link lasts 10 minutes.")}
            </AppText>
          }
        >
          <GradientButton title={t("mobile.auth.backToLogIn", "Back to log in")} onPress={() => router.replace("/login")} />
          <Button title={t("mobile.auth.sendAgain", "Didn't get it? Send again")} variant="secondary" onPress={() => forgot.reset()} />
        </StatusLayout>
      </ColoredPage>
    );
  }

  return (
    <AuthShell
      title={t("mobile.auth.forgotTitle", "Forgot your password?")}
      subtitle={t("mobile.auth.forgotLede", "It happens. Enter your email and we'll send a link to choose a new one.")}
      onBack={goBack}
    >
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.email", "Email")}
            icon="mail-outline"
            placeholder={t("mobile.auth.emailPlaceholder", "you@example.com")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.email?.message}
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

      <AuthLinkLine text={t("mobile.auth.rememberedIt", "Remembered it?")} link={t("mobile.auth.logIn", "Log in")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))} />
    </AuthShell>
  );
}
