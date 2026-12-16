import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { AuthBanner, AuthField, AuthLinkLine, AuthShell, makeLoginSchema, useLogin, type LoginForm } from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, GradientButton } from "@/ui";

export default function LoginScreen() {
  const { spacing, gold } = useTheme();
  const t = useT();
  const login = useLogin();
  const schema = useMemo(() => makeLoginSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  // On success the session status changes and the root gate moves the user on.
  // Banned or suspended, with the right password: the appeal screen.
  const onSubmit = () =>
    void handleSubmit((form) =>
      login.mutate(form, {
        onError: (err) => {
          const b = isApiError(err) ? err.body : null;
          if (isApiError(err) && err.status === 403 && typeof b?.appealToken === "string") {
            router.push({ pathname: "/appeal", params: { token: b.appealToken } });
          }
        },
      }),
    )();
  // 401: the pair doesn't match. Say so once, at the top, and outline both fields.
  const mismatch = isApiError(login.error) && login.error.status === 401;
  const banner = login.isError ? (
    <AuthBanner
      icon="lock-outline"
      message={mismatch ? t("mobile.auth.loginMismatchNoReset", "That email and password don't match. Check them and try again.") : errorMessage(login.error)}
    />
  ) : null;

  return (
    <AuthShell
      title={t("mobile.auth.welcomeBackTitle", "Welcome")}
      titleAccent={t("mobile.auth.welcomeBackAccent", "back.")}
      subtitle={t("mobile.auth.loginLede", "Good to see you. The community missed you.")}
      banner={banner}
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
            invalid={mismatch}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.password", "Password")}
            icon="lock-outline"
            placeholder={t("mobile.auth.passwordPlaceholder", "Your password")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.password?.message}
            invalid={mismatch}
            revealable
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={onSubmit}
          />
        )}
      />
      {/* ON STANDBY (Dec 2026): password reset needs email, which isn't set up yet. Restore when the client approves email.
      <View style={{ alignItems: "flex-end", marginTop: -spacing.xs }}>
        <Pressable onPress={() => router.push("/forgot-password")} accessibilityRole="link" hitSlop={spacing.sm} style={{ paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.xs }}>
          <AppText style={{ fontSize: 12.5, lineHeight: 17, color: gold }}>{t("mobile.auth.forgotShort", "Forgot password?")}</AppText>
        </Pressable>
      </View>
      */}

      <GradientButton title={t("mobile.auth.logIn", "Log in")} loading={login.isPending} onPress={onSubmit} />

      <AuthLinkLine text={t("mobile.auth.newHereShort", "New here?")} link={t("mobile.auth.createAnAccount", "Create an account")} onPress={() => router.push("/signup")} />

      <Pressable onPress={() => router.push("/admin")} accessibilityRole="link" style={{ alignSelf: "center", paddingVertical: spacing.md, marginTop: spacing.xl }}>
        <AppText tone="subtle" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {t("mobile.auth.staffAdmin", "Staff? Open the admin console")}
        </AppText>
      </Pressable>
    </AuthShell>
  );
}
