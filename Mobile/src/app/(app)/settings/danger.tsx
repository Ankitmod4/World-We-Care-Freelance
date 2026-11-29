import { useState } from "react";
import { Pressable, View } from "react-native";
import { FormError } from "@/features/auth";
import { useDeactivate, useDeleteAccount } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Card, Icon, Page, SegmentedControl, TextField } from "@/ui";

type Action = "deactivate" | "delete";

export default function DangerZoneScreen() {
  const { colors, spacing } = useTheme();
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
            title: "Deactivate your account?",
            message: "You'll be signed out and can't sign back in. Only our team can turn it back on — contact us if you change your mind.",
            confirmText: "Deactivate",
            destructive: true,
          }
        : {
            title: "Delete your account forever?",
            message: "This permanently deletes your posts, comments, gratitude, messages and journal. It can't be undone.",
            confirmText: "Delete forever",
            destructive: true,
          },
    );
    if (!ok) return;
    if (action === "deactivate") deactivate.mutate({ currentPassword: password });
    else remove.mutate({ currentPassword: password, confirm: "DELETE" });
  };

  return (
    <Page area="danger" title="Danger zone ⚠️" subtitle="Take a break, or leave for good.">
      <SegmentedControl<Action>
        options={[
          { value: "deactivate", label: "Deactivate" },
          { value: "delete", label: "Delete" },
        ]}
        value={action}
        onChange={(v) => {
          setAction(v);
          setTyped("");
        }}
        color={statusColors.danger}
        accessibilityLabel="Deactivate or delete"
      />

      <Card color={statusColors.danger} tinted padding={spacing.lg}>
        <AppText variant="cardTitle">{action === "deactivate" ? "Deactivate your account" : "Delete your account"}</AppText>
        {action === "deactivate" ? (
          <AppText tone="muted">
            Your account is paused and you're signed out. You can't reactivate it yourself — our team can, if you ask.
          </AppText>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {[
              "Your posts, comments and gratitude entries",
              "Your direct messages and chat messages",
              "Your journal, streaks and badges",
            ].map((line) => (
              <View key={line} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
                <Icon name="remove-circle-outline" size={18} color={colors.danger} />
                <AppText style={{ flex: 1 }}>{line}</AppText>
              </View>
            ))}
            <AppText variant="caption" tone="muted">
              Places, events and reports you submitted stay, without your name. This can't be undone.
            </AppText>
          </View>
        )}

        <TextField
          label="Current password"
          value={password}
          onChangeText={setPassword}
          leading={<Icon name="lock-outline" size={20} />}
          trailing={
            <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? "Hide password" : "Show password"} hitSlop={spacing.md}>
              <Icon name={show ? "visibility-off" : "visibility"} size={20} />
            </Pressable>
          }
          secureTextEntry={!show}
          autoComplete="current-password"
        />
        {action === "delete" ? (
          <TextField
            label='Type DELETE to confirm'
            value={typed}
            onChangeText={setTyped}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="DELETE"
            error={typed.length > 0 && typed !== "DELETE" ? "Type DELETE in capitals." : undefined}
          />
        ) : null}

        {mutation.isError ? <FormError message={errorMessage(mutation.error)} /> : null}
        {remove.isPending ? (
          <AppText variant="caption" tone="muted" align="center">
            Deleting everything — this can take a few seconds. Please keep the app open.
          </AppText>
        ) : null}

        <Button
          title={action === "deactivate" ? "Deactivate account" : "Delete my account"}
          loadingTitle={action === "deactivate" ? "Deactivating…" : "Deleting…"}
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
