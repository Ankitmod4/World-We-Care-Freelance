import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable } from "react-native";
import { router } from "expo-router";
import { FormError, makeChangePasswordSchema, PasswordStrengthMeter, type ChangePasswordForm } from "@/features/auth";
import { useChangePassword } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, GradientButton, Icon, Page, TextField, toast } from "@/ui";

export default function ChangePasswordScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const schema = useMemo(() => makeChangePasswordSchema(t), [t]);
  const a = useArea("profile");
  const change = useChangePassword();
  const [show, setShow] = useState(false);
  const { control, handleSubmit, formState } = useForm<ChangePasswordForm>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { currentPassword: "", password: "", confirm: "" },
  });
  const newPassword = useWatch({ control, name: "password" });

  const submit = handleSubmit((f) =>
    change.mutate(f, {
      onSuccess: () => {
        toast(t("mobile.settings.passwordChanged", "Password changed. Other devices were signed out 🔒"), "success");
        router.back();
      },
    }),
  );

  const eye = (
    <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? t("mobile.settings.hidePasswords", "Hide passwords") : t("mobile.settings.showPasswords", "Show passwords")} hitSlop={spacing.md} style={{ padding: spacing.xs }}>
      <Icon name={show ? "visibility-off" : "visibility"} size={20} />
    </Pressable>
  );

  const fields: { name: keyof ChangePasswordForm; label: string; auto: "current-password" | "new-password" }[] = [
    { name: "currentPassword", label: t("mobile.settings.currentPassword", "Current password"), auto: "current-password" },
    { name: "password", label: t("mobile.settings.newPassword", "New password"), auto: "new-password" },
    { name: "confirm", label: t("mobile.settings.confirmNewPassword", "Confirm new password"), auto: "new-password" },
  ];

  return (
    <Page area="profile" title={t("mobile.settings.passwordTitle", "Password 🔒")} subtitle={t("mobile.settings.passwordSubtitle", "Changing it signs you out everywhere else.")}>
      <Card padding={spacing.lg}>
        {fields.map((f, i) => (
          <Controller
            key={f.name}
            control={control}
            name={f.name}
            render={({ field }) => (
              <>
              <TextField
                label={f.label}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={formState.errors[f.name]?.message}
                leading={<Icon name="lock-outline" size={20} />}
                trailing={i === 0 ? eye : undefined}
                secureTextEntry={!show}
                autoComplete={f.auto}
                textContentType={f.auto === "new-password" ? "newPassword" : "password"}
              />
              {f.name === "password" ? <PasswordStrengthMeter password={newPassword} /> : null}
              </>
            )}
          />
        ))}
        {change.isError ? <FormError message={errorMessage(change.error)} /> : null}
        <GradientButton title={t("mobile.settings.changePassword", "Change password")} loadingTitle={t("mobile.settings.saving", "Saving…")} loading={change.isPending} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.settings.passwordEmailNote", "We'll email you to confirm the change.")}
        </AppText>
      </Card>
    </Page>
  );
}
