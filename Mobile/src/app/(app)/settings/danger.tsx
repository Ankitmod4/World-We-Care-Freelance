import { useState } from "react";
import { Pressable, View } from "react-native";
import { FormError } from "@/features/auth";
import { useDeactivate, useDeleteAccount } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Card, Icon, Page, SegmentedControl, TextField } from "@/ui";

type Action = "deactivate" | "delete";

export default function DangerZoneScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const [action, setAction] = useState<Action>("deactivate");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState("");
  const deactivate = useDeactivate();
  const remove = useDeleteAccount();

  const mutation = action === "deactivate" ? deactivate : remove;
  const ready = password.length > 0 && (action === "deactivate" || typed === "DELETE");

  const submit = async () => {
    const ok = await confirmAction(
      action === "deactivate"
        ? {
            title: t("mobile.settings.deactivateConfirmTitle", "Deactivate your account?"),
            message: t("mobile.settings.deactivateConfirmMessage", "You'll be signed out and can't sign back in. Only our team can turn it back on — contact us if you change your mind."),
            confirmText: t("mobile.settings.deactivate", "Deactivate"),
            destructive: true,
          }
        : {
            title: t("mobile.settings.deleteConfirmTitle", "Delete your account forever?"),
            message: t("mobile.settings.deleteConfirmMessage", "This permanently deletes your posts, comments, gratitude, messages and journal. It can't be undone."),
            confirmText: t("mobile.settings.deleteForever", "Delete forever"),
            destructive: true,
          },
    );
    if (!ok) return;
    if (action === "deactivate") deactivate.mutate({ currentPassword: password });
    else remove.mutate({ currentPassword: password, confirm: "DELETE" });
  };

  return (
    <Page area="danger" title={t("mobile.settings.dangerZone", "Danger zone ⚠️")} subtitle={t("mobile.settings.dangerSubtitle", "Take a break, or leave for good.")}>
      <SegmentedControl<Action>
        options={[
          { value: "deactivate", label: t("mobile.settings.deactivate", "Deactivate") },
          { value: "delete", label: t("mobile.settings.delete", "Delete") },
        ]}
        value={action}
        onChange={(v) => {
          setAction(v);
          setTyped("");
        }}
        color={statusColors.danger}
        accessibilityLabel={t("mobile.settings.deactivateOrDeleteA11y", "Deactivate or delete")}
      />

      <Card color={statusColors.danger} tinted padding={spacing.lg}>
        <AppText variant="cardTitle">{action === "deactivate" ? t("mobile.settings.deactivateHeading", "Deactivate your account") : t("mobile.settings.deleteHeading", "Delete your account")}</AppText>
        {action === "deactivate" ? (
          <AppText tone="muted">
            {t("mobile.settings.deactivateExplain", "Your account is paused and you're signed out. You can't reactivate it yourself — our team can, if you ask.")}
          </AppText>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {[
              t("mobile.settings.deleteLosePosts", "Your posts, comments and gratitude entries"),
              t("mobile.settings.deleteLoseMessages", "Your direct messages and chat messages"),
              t("mobile.settings.deleteLoseJournal", "Your journal, streaks and badges"),
            ].map((line) => (
              <View key={line} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
                <Icon name="remove-circle-outline" size={18} color={colors.danger} />
                <AppText style={{ flex: 1 }}>{line}</AppText>
              </View>
            ))}
            <AppText variant="caption" tone="muted">
              {t("mobile.settings.deleteKeeps", "Places, events and reports you submitted stay, without your name. This can't be undone.")}
            </AppText>
          </View>
        )}

        <TextField
          label={t("mobile.settings.currentPassword", "Current password")}
          value={password}
          onChangeText={setPassword}
          leading={<Icon name="lock-outline" size={20} />}
          trailing={
            <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? t("mobile.auth.hidePassword", "Hide password") : t("mobile.auth.showPassword", "Show password")} hitSlop={spacing.md}>
              <Icon name={show ? "visibility-off" : "visibility"} size={20} />
            </Pressable>
          }
          secureTextEntry={!show}
          autoComplete="current-password"
        />
        {action === "delete" ? (
          <TextField
            label={t("mobile.settings.typeDelete", "Type DELETE to confirm")}
            value={typed}
            onChangeText={setTyped}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="DELETE"
            error={typed.length > 0 && typed !== "DELETE" ? t("mobile.settings.typeDeleteError", "Type DELETE in capitals.") : undefined}
          />
        ) : null}

        {mutation.isError ? <FormError message={errorMessage(mutation.error)} /> : null}
        {remove.isPending ? (
          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.settings.deletingWait", "Deleting everything — this can take a few seconds. Please keep the app open.")}
          </AppText>
        ) : null}

        <Button
          title={action === "deactivate" ? t("mobile.settings.deactivateAccount", "Deactivate account") : t("mobile.settings.deleteMyAccount", "Delete my account")}
          loadingTitle={action === "deactivate" ? t("mobile.settings.deactivating", "Deactivating…") : t("mobile.settings.deleting", "Deleting…")}
          variant="primary"
          color={statusColors.danger}
          loading={mutation.isPending}
          disabled={!ready}
          onPress={() => void submit()}
        />
      </Card>
    </Page>
  );
}
