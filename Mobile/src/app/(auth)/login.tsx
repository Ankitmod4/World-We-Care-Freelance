import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "expo-router";
import { Pressable, View } from "react-native";
import { AuthShell, FormError, loginSchema, useLogin, type LoginForm } from "@/features/auth";
import { errorMessage } from "@/lib/api";
import { useTheme } from "@/theme";
import { AppText, Button, Divider, GradientButton, Icon, TextField } from "@/ui";

export default function LoginScreen() {
  const { spacing } = useTheme();
  const login = useLogin();
  const [showPassword, setShowPassword] = useState(false);
  const { control, handleSubmit, formState } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  // On success the session status changes and the root gate moves the user on.
  const onSubmit = () => void handleSubmit((form) => login.mutate(form))();

  return (
    <AuthShell title="Welcome back 👋" subtitle="Sign in to keep showing up for each other.">
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <TextField
            label="Email"
            placeholder="you@example.com"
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
              label="Password"
              placeholder="Your password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.password?.message}
              leading={<Icon name="lock-outline" size={20} />}
              trailing={
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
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

      <GradientButton title="Sign in" loading={login.isPending} onPress={onSubmit} />

      <Divider label="New to World We Care?" />

      <Link href="/signup" asChild>
        <Button title="Create an account" variant="secondary" />
      </Link>

      <Link href="/admin" accessibilityRole="link" style={{ alignSelf: "center", paddingVertical: spacing.sm }}>
        <AppText variant="caption" tone="muted">
          Staff? Open the admin console
        </AppText>
      </Link>
    </AuthShell>
  );
}
