import { useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router, useLocalSearchParams } from "expo-router";
import {
  AuthField,
  AuthShell,
  FormError,
  PasswordChecks,
  makeResetPasswordSchema,
  useResetPassword,
  type ResetPasswordForm,
  useSession,
} from "@/features/auth";
import { errorMessage, isApiError, queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { pageArea } from "@/theme";
import { Button, ColoredPage, GradientButton } from "@/ui";
import { StatusLayout, StatusTile } from "@/ui/StateViews";

const TOKEN_RE = /^[a-f0-9]{64}$/;

/**
 * "Choose a new password", opened from the emailed link: /reset-password?token=<64 hex>
 * (needs universal / app links for the site domain to open in the app).
 * The link lasts 10 minutes and works once. Success signs every session out.
 */
export default function ResetPasswordScreen() {
  const { token = "" } = useLocalSearchParams<{ token?: string }>();
  const t = useT();
  const reset = useResetPassword();
  const schema = useMemo(() => makeResetPasswordSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ResetPasswordForm>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { password: "", confirm: "" },
  });
  const password = useWatch({ control, name: "password" });
  const confirm = useWatch({ control, name: "confirm" });

  const validToken = TOKEN_RE.test(token.trim());
  const linkDead = isApiError(reset.error) && reset.error.status === 400 && /link/i.test(reset.error.message);
  const goLogin = () => router.replace("/login");

  if (!validToken || linkDead) {
    return (
      <ColoredPage area={pageArea("index")}>
        <StatusLayout
          onBack={goLogin}
          art={<StatusTile icon="link-off" />}
          title={t("mobile.auth.linkBrokenTitle", "That link doesn't work")}
          message={linkDead ? errorMessage(reset.error) : t("mobile.auth.resetLinkIncomplete", "It looks incomplete. Reset links expire after 10 minutes and work once.")}
        >
          <GradientButton title={t("mobile.auth.sendNewLink", "Send me a new link")} icon="mail-outline" onPress={() => router.replace("/forgot-password")} />
          <Button title={t("mobile.auth.backToLogIn", "Back to log in")} variant="secondary" onPress={goLogin} />
        </StatusLayout>
      </ColoredPage>
    );
  }

  if (reset.isSuccess) {
    return (
      <ColoredPage area={pageArea("index")}>
        <StatusLayout
          art={<StatusTile icon="check" tone="success" />}
          title={t("mobile.auth.passwordChangedTitle", "Password changed")}
          message={t("mobile.auth.passwordChangedSignedOut", "You're all set. For your safety, every device was signed out, so log in with your new password.")}
        >
          <GradientButton title={t("mobile.auth.logIn", "Log in")} onPress={goLogin} />
        </StatusLayout>
      </ColoredPage>
    );
  }

  const submit = handleSubmit((f) =>
    reset.mutate(
      { token: token.trim(), password: f.password, confirm: f.confirm },
      {
        onSuccess: () => {
          // The server signed every session out — drop ours too, so "Log in" works
          // even when the link was opened while signed in.
          queryClient.clear();
          useSession.getState().clearLocal();
        },
      },
    ),
  );

  return (
    <AuthShell
      title={t("mobile.auth.resetTitle", "Choose a new password")}
      subtitle={t("mobile.auth.resetLede", "Pick something you'll remember. You'll log in with it on every device.")}
      onBack={goLogin}
    >
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.newPassword", "New password")}
            icon="lock-outline"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.password?.message}
            revealable
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
          />
        )}
      />
      <Controller
        control={control}
        name="confirm"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.typeItAgain", "Type it again")}
            icon="lock-outline"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={formState.errors.confirm?.message}
            revealable
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
        )}
      />
      <PasswordChecks password={password} confirm={confirm} />
      {reset.isError ? <FormError message={errorMessage(reset.error)} /> : null}
      <GradientButton title={t("mobile.auth.saveNewPassword", "Save new password")} loadingTitle={t("mobile.auth.saving", "Saving…")} loading={reset.isPending} onPress={() => void submit()} />
    </AuthShell>
  );
}
