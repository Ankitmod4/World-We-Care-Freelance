import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  AuthShell,
  FormError,
  PasswordStrengthMeter,
  makeResetPasswordSchema,
  useResetPassword,
  type ResetPasswordForm,
  useSession,
} from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField } from "@/ui";

const TOKEN_RE = /^[a-f0-9]{64}$/;

/**
 * Opened from the emailed link: /reset-password?token=<64 hex>
 * (needs universal / app links for the site domain to open in the app).
 * The link lasts 10 minutes and works once. Success signs every session out.
 */
export default function ResetPasswordScreen() {
  const { colors, spacing, radius } = useTheme();
  const { token = "" } = useLocalSearchParams<{ token?: string }>();
  const t = useT();
  const reset = useResetPassword();
  const schema = useMemo(() => makeResetPasswordSchema(t), [t]);
  const [show, setShow] = useState(false);
  const { control, handleSubmit, formState } = useForm<ResetPasswordForm>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { password: "", confirm: "" },
  });
  const password = useWatch({ control, name: "password" });

  const validToken = TOKEN_RE.test(token.trim());
  const linkDead = isApiError(reset.error) && reset.error.status === 400 && /link/i.test(reset.error.message);
  const goLogin = () => router.replace("/login");

  if (!validToken || linkDead) {
    return (
      <AuthShell title={t("mobile.auth.linkBrokenTitle", "That link doesn't work 🔗")} subtitle={linkDead ? errorMessage(reset.error) : t("mobile.auth.resetLinkIncomplete", "It looks incomplete. Reset links expire after 10 minutes and work once.")} onBack={goLogin}>
        <GradientButton title={t("mobile.auth.sendNewLink", "Send me a new link")} icon="mail-outline" onPress={() => router.replace("/forgot-password")} />
        <Button title={t("mobile.auth.backToSignIn", "Back to sign in")} variant="secondary" onPress={goLogin} />
      </AuthShell>
    );
  }

  if (reset.isSuccess) {
    return (
      <AuthShell title={t("mobile.auth.passwordChangedTitle", "Password changed 🎉")} subtitle={t("mobile.auth.passwordChangedSubtitle", "You're all set. Sign in with your new password.")} onBack={goLogin}>
        <View style={{ flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.successSoft }}>
          <Icon name="verified-user" size={24} color={colors.success} />
          <AppText style={{ flex: 1 }}>{t("mobile.auth.allDevicesSignedOut", "For your safety, every device was signed out.")}</AppText>
        </View>
        <GradientButton title={t("mobile.auth.signIn", "Sign in")} onPress={goLogin} />
      </AuthShell>
    );
  }

  const submit = handleSubmit((f) =>
    reset.mutate(
      { token: token.trim(), password: f.password, confirm: f.confirm },
      {
        onSuccess: () => {
          // The server signed every session out — drop ours too, so "Sign in" works
          // even when the link was opened while signed in.
          queryClient.clear();
          useSession.getState().clearLocal();
        },
      },
    ),
  );

  const eye = (
    <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? t("mobile.auth.hidePasswords", "Hide passwords") : t("mobile.auth.showPasswords", "Show passwords")} hitSlop={spacing.md} style={{ padding: spacing.xs }}>
      <Icon name={show ? "visibility-off" : "visibility"} size={20} />
    </Pressable>
  );

  return (
    <AuthShell title={t("mobile.auth.resetTitle", "Choose a new password 🔑")} subtitle={t("mobile.auth.resetSubtitle", "Make it something you haven't used here before.")} onBack={goLogin}>
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <TextField
            label={t("mobile.auth.newPassword", "New password")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.password?.message}
            leading={<Icon name="lock-outline" size={20} />}
            trailing={eye}
            secureTextEntry={!show}
            autoComplete="new-password"
            textContentType="newPassword"
          />
        )}
      />
      <PasswordStrengthMeter password={password} />
      <Controller
        control={control}
        name="confirm"
        render={({ field }) => (
          <TextField
            label={t("mobile.auth.confirmNewPassword", "Confirm new password")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.confirm?.message}
            leading={<Icon name="lock-outline" size={20} />}
            secureTextEntry={!show}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
        )}
      />
      {reset.isError ? <FormError message={errorMessage(reset.error)} /> : null}
      <GradientButton title={t("mobile.auth.saveNewPassword", "Save new password")} loadingTitle={t("mobile.auth.saving", "Saving…")} loading={reset.isPending} onPress={() => void submit()} />
    </AuthShell>
  );
}
