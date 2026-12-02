import { Modal, Platform, Pressable, View } from "react-native";
import { copyText } from "@/features/messages";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, toast } from "@/ui";

/** Copy a value (web clipboard; native share sheet, which offers "Copy") and say what happened. */
export async function copyWithToast(value: string): Promise<void> {
  const t = getT();
  const r = await copyText(value);
  if (r === "copied") toast(t("mobile.admin.copied", "Copied."), "success");
  else if (r === "failed") toast(t("mobile.admin.copyFailed", "Couldn't copy — select the text and copy it by hand."), "error");
}

export interface OneTimeSecretProps {
  /** Null hides the dialog. */
  secret: string | null;
  title: string;
  /** Who it's for (shown above the secret). */
  message?: string;
  onClose: () => void;
}

/**
 * Shows a password the server returns exactly once (invite / reset) with a
 * Copy button. The value lives only in the caller's state — never cached.
 */
export function OneTimeSecret({ secret, title, message, onClose }: OneTimeSecretProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const mono = { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 18, letterSpacing: 1 } as const;

  return (
    <Modal visible={!!secret} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, alignItems: "center", justifyContent: "center", padding: spacing.lg }}>
        <View style={{ width: "100%", maxWidth: 460, backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md }}>
          <AppText variant="section" accessibilityRole="header">
            {title}
          </AppText>
          {message ? <AppText tone="muted">{message}</AppText> : null}
          <Pressable
            onPress={() => (secret ? void copyWithToast(secret) : undefined)}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.admin.secret.copyA11y", "Password. Tap to copy")}
            style={{ minHeight: 44, justifyContent: "center", padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
          >
            <AppText selectable style={[mono, { color: colors.text }]}>
              {secret ?? ""}
            </AppText>
          </Pressable>
          <Card color={statusColors.warning} tinted padding={spacing.md}>
            <AppText variant="caption">{t("mobile.admin.secret.onceWarning", "It's shown only this once and isn't emailed. Share it securely.")}</AppText>
          </Card>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, justifyContent: "flex-end" }}>
            <Button title={t("mobile.admin.secret.copy", "Copy password")} icon="content-copy" variant="tonal" color={a.color} textColor={a.text} onPress={() => (secret ? void copyWithToast(secret) : undefined)} />
            <Button title={t("mobile.admin.secret.done", "Done")} icon="check" color={a.strong} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
