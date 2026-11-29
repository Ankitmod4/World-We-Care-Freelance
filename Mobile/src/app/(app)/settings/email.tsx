import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pressable, View } from "react-native";
import { emailChangeSchema, FormError, type EmailChangeForm } from "@/features/auth";
import { useCancelEmailChange, useChangeEmail, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, GradientButton, Icon, LoadingView, Page, TextField, toast } from "@/ui";

export default function ChangeEmailScreen() {
  const { spacing } = useTheme();
  const a = useArea("profile");
  const settings = useSettings();
  const change = useChangeEmail();
  const cancel = useCancelEmailChange();
  const [showPassword, setShowPassword] = useState(false);
  const { control, handleSubmit, formState, reset } = useForm<EmailChangeForm>({
    resolver: zodResolver(emailChangeSchema),
    defaultValues: { email: "", currentPassword: "" },
  });

  const s = settings.data?.settings;

  const submit = handleSubmit((f) =>
    change.mutate(
      { email: f.email.trim().toLowerCase(), currentPassword: f.currentPassword },
      {
        onSuccess: (r) => {
          reset();
          toast(`Check ${r.pendingEmail} for a link 📬`, "success");
        },
      },
    ),
  );

  const onCancel = async () => {
    if (!(await confirmAction({ title: "Cancel the email change?", message: "The link we sent stops working.", confirmText: "Cancel change", cancelText: "Keep it" }))) return;
    cancel.mutate(undefined, { onSuccess: () => toast("Email change cancelled.", "success"), onError: (e) => toast(errorMessage(e), "error") });
  };

  return (
    <Page area="profile" title="Email ✉️" subtitle="Where we send links and receipts.">
      {!s ? (
        <LoadingView />
      ) : (
        <>
          <Card padding={spacing.lg}>
            <AppText variant="micro" tone="muted" style={{ textTransform: "uppercase" }}>
              Current email
            </AppText>
            <AppText variant="cardTitle">{s.email}</AppText>
            {s.pendingEmail ? (
              <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: 14, backgroundColor: alpha(statusColors.warning, "1A") }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Icon name="hourglass-top" size={18} color={statusColors.warning} />
                  <AppText style={{ flex: 1, fontWeight: "600" }}>Waiting for you to confirm {s.pendingEmail}</AppText>
                </View>
                <AppText variant="caption" tone="muted">
                  Open the link we sent to the new address (it lasts 1 hour; it opens in your browser). Until then, keep using {s.email}.
                </AppText>
                <Button title="Cancel change" variant="ghost" size="sm" color={statusColors.danger} loading={cancel.isPending} onPress={() => void onCancel()} style={{ alignSelf: "flex-start" }} />
              </View>
            ) : null}
          </Card>

          <Card padding={spacing.lg}>
            <AppText variant="cardTitle">Change your email</AppText>
            <Controller
              control={control}
              name="email"
              render={({ field }) => (
                <TextField
                  label="New email"
                  placeholder="you@example.com"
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
                  label="Current password"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={formState.errors.currentPassword?.message}
                  leading={<Icon name="lock-outline" size={20} />}
                  trailing={
                    <Pressable onPress={() => setShowPassword((v) => !v)} accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} hitSlop={spacing.md}>
                      <Icon name={showPassword ? "visibility-off" : "visibility"} size={20} />
                    </Pressable>
                  }
                  secureTextEntry={!showPassword}
                  autoComplete="current-password"
                />
              )}
            />
            {change.isError ? <FormError message={errorMessage(change.error)} /> : null}
            <GradientButton title="Send confirmation link" loadingTitle="Sending…" loading={change.isPending} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
          </Card>
        </>
      )}
    </Page>
  );
}
