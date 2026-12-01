import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "expo-router";
import { Pressable, View } from "react-native";
import { AuthShell, FormError, makeLoginSchema, useLogin, type LoginForm } from "@/features/auth";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Divider, GradientButton, Icon, TextField } from "@/ui";

export default function LoginScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const login = useLogin();
  const schema = useMemo(() => makeLoginSchema(t), [t]);
  const [showPassword, setShowPassword] = useState(false);
  const { control, handleSubmit, formState } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  // On success the session status changes and the root gate moves the user on.
  const onSubmit = () => void handleSubmit((form) => login.mutate(form))();

  return (
    <AuthShell title={t("mobile.auth.loginTitle", "Welcome back 👋")} subtitle={t("mobile.auth.loginSubtitle", "Sign in to keep showing up for each other.")}>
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
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
          />
        )}
      />

      <View style={{ gap: spacing.sm }}>
        <Controller
          control={control}
          name="password"
          render={({ field }) => (
            <TextField
              label={t("mobile.auth.password", "Password")}
              placeholder={t("mobile.auth.passwordPlaceholder", "Your password")}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.password?.message}
              leading={<Icon name="lock-outline" size={20} />}
              trailing={
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? t("mobile.auth.hidePassword", "Hide password") : t("mobile.auth.showPassword", "Show password")}
                  hitSlop={spacing.md}
                  style={{ padding: spacing.xs }}
                >
                  <Icon name={showPassword ? "visibility-off" : "visibility"} size={20} />
                </Pressable>
              }
              secureTextEntry={!showPassword}
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={onSubmit}
            />
          )}
        />
        {/* Hidden for now: the reset email can't be sent yet. The route and screen are kept.
        <View style={{ alignItems: "flex-end" }}>
          <Link href="/forgot-password" accessibilityRole="link" style={{ paddingVertical: spacing.xs }}>
            <AppText variant="label" tone="brand">
              Forgot password?
            </AppText>
          </Link>
        </View>
        */}
      </View>

      {login.isError ? <FormError message={errorMessage(login.error)} /> : null}

      <GradientButton title={t("mobile.auth.signIn", "Sign in")} loading={login.isPending} onPress={onSubmit} />

      <Divider label={t("mobile.auth.newHere", "New to World We Care?")} />

      <Link href="/signup" asChild>
        <Button title={t("mobile.auth.createAccount", "Create an account")} variant="secondary" />
      </Link>

      <Link href="/admin" accessibilityRole="link" style={{ alignSelf: "center", paddingVertical: spacing.sm }}>
        <AppText variant="caption" tone="muted">
          {t("mobile.auth.staffAdmin", "Staff? Open the admin console")}
        </AppText>
      </Link>
    </AuthShell>
  );
}
