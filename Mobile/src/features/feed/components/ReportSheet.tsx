import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/api";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField, toast } from "@/ui";
import type { Feed as F } from "@/types/api-types";

/** Same values, labels and hints as the website (src/lib/report-reasons.ts). */
export const REPORT_REASONS: readonly { value: F.FeedReportReason; label: string; hint: string }[] = [
  { value: "SPAM", label: "Spam", hint: "Ads, scams, off-topic promotion." },
  { value: "HARASSMENT", label: "Harassment", hint: "Targeting someone with hostility." },
  { value: "HATE_SPEECH", label: "Hate speech", hint: "Attacking people for who they are." },
  { value: "SELF_HARM", label: "Self-harm", hint: "Encourages or celebrates hurting oneself." },
  { value: "ADULT_CONTENT", label: "Adult content", hint: "Explicit material." },
  { value: "MISINFORMATION", label: "Misinformation", hint: "False or misleading claim." },
  { value: "OFF_TOPIC", label: "Off-topic", hint: "Doesn't belong on this wall." },
  { value: "OTHER", label: "Other", hint: "Something else." },
];

export interface ReportSheetProps {
  visible: boolean;
  /** "post" or "comment" — used in the copy. */
  what: string;
  onClose: () => void;
  onSubmit: (b: F.FeedReportRequest) => Promise<F.FeedReportResponse>;
}

/** Bottom sheet: pick a reason (with hints), optional notes (≤2000), send. */
export function ReportSheet({ visible, what, onClose, onSubmit }: ReportSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("danger");
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<F.FeedReportReason | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    setReason(null);
    setNotes("");
    onClose();
  };

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      const r = await onSubmit({ reason, ...(notes.trim() ? { notes: notes.trim().slice(0, 2000) } : {}) });
      toast(r.duplicate ? "You've already reported this — thanks, the team has it." : "Thanks — our moderators will take a look. 🛡️", "success");
      close();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={close} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={{ maxHeight: "85%", backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.sm }}>
          <Icon name="flag" size={22} color={a.color} />
          <AppText variant="section" style={{ flex: 1 }}>
            Report this {what}
          </AppText>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="close" size={22} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
          <AppText variant="caption" tone="muted">
            Reports are private. The author isn't told who reported them.
          </AppText>
          <View accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
            {REPORT_REASONS.map((r) => {
              const on = reason === r.value;
              return (
                <Pressable
                  key={r.value}
                  onPress={() => setReason(r.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${r.label}. ${r.hint}`}
                  style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: on ? a.color : colors.border, backgroundColor: on ? alpha(a.color, "12") : "transparent" }}
                >
                  <Icon name={on ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={on ? a.color : colors.textMuted} />
                  <View style={{ flex: 1, paddingVertical: spacing.xs }}>
                    <AppText variant="label">{r.label}</AppText>
                    <AppText variant="caption" tone="muted">
                      {r.hint}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <TextField label="Anything else? (optional)" value={notes} onChangeText={(t) => setNotes(t.slice(0, 2000))} multiline placeholder="Add details that help the moderators" hint={`${notes.length}/2000`} />
          <GradientButton title="Send report" loadingTitle="Sending…" loading={busy} disabled={!reason} gradient={[a.strong, a.deep]} onPress={() => void send()} />
          <Button title="Cancel" variant="ghost" color={colors.textMuted} onPress={close} />
        </ScrollView>
      </View>
    </Modal>
  );
}
