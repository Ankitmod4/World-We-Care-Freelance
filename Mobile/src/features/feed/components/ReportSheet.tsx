import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField, toast } from "@/ui";
import type { Feed as F } from "@/types/api-types";

/** Same values, labels and hints as the website (src/lib/report-reasons.ts). Translate with `t.msg()`. */
export const REPORT_REASONS: readonly { value: F.FeedReportReason; label: Msg; hint: Msg }[] = [
  { value: "SPAM", label: msg("mobile.feed.reasonSpam", "Spam"), hint: msg("mobile.feed.reasonSpamHint", "Ads, scams, off-topic promotion.") },
  { value: "HARASSMENT", label: msg("mobile.feed.reasonHarassment", "Harassment"), hint: msg("mobile.feed.reasonHarassmentHint", "Targeting someone with hostility.") },
  { value: "HATE_SPEECH", label: msg("mobile.feed.reasonHateSpeech", "Hate speech"), hint: msg("mobile.feed.reasonHateSpeechHint", "Attacking people for who they are.") },
  { value: "SELF_HARM", label: msg("mobile.feed.reasonSelfHarm", "Self-harm"), hint: msg("mobile.feed.reasonSelfHarmHint", "Encourages or celebrates hurting oneself.") },
  { value: "ADULT_CONTENT", label: msg("mobile.feed.reasonAdult", "Adult content"), hint: msg("mobile.feed.reasonAdultHint", "Explicit material.") },
  { value: "MISINFORMATION", label: msg("mobile.feed.reasonMisinformation", "Misinformation"), hint: msg("mobile.feed.reasonMisinformationHint", "False or misleading claim.") },
  { value: "OFF_TOPIC", label: msg("mobile.feed.reasonOffTopic", "Off-topic"), hint: msg("mobile.feed.reasonOffTopicHint", "Doesn't belong on this wall.") },
  { value: "OTHER", label: msg("mobile.feed.reasonOther", "Other"), hint: msg("mobile.feed.reasonOtherHint", "Something else.") },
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
  const t = useT();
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
      toast(r.duplicate ? t("mobile.feed.reportDuplicate", "You've already reported this — thanks, the team has it.") : t("mobile.feed.reportThanks", "Thanks — our moderators will take a look. 🛡️"), "success");
      close();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={close} accessibilityLabel={t("mobile.feed.close", "Close")} accessibilityRole="button" />
      <View style={{ maxHeight: "85%", backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.sm }}>
          <Icon name="flag" size={22} color={a.color} />
          <AppText variant="section" style={{ flex: 1 }}>
            {what === "post"
              ? t("mobile.feed.reportThisPost", "Report this post")
              : what === "comment"
                ? t("mobile.feed.reportThisComment", "Report this comment")
                : what === "message"
                  ? t("mobile.feed.reportThisMessage", "Report this message")
                  : t("mobile.feed.reportThis", "Report this {what}", { what })}
          </AppText>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("mobile.feed.close", "Close")}>
            <Icon name="close" size={22} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
          <AppText variant="caption" tone="muted">
            {t("mobile.feed.reportPrivate", "Reports are private. The author isn't told who reported them.")}
          </AppText>
          <View accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
            {REPORT_REASONS.map((r) => {
              const on = reason === r.value;
              const label = t.msg(r.label);
              const hint = t.msg(r.hint);
              return (
                <Pressable
                  key={r.value}
                  onPress={() => setReason(r.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${label}. ${hint}`}
                  style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: on ? a.color : colors.border, backgroundColor: on ? alpha(a.color, "12") : "transparent" }}
                >
                  <Icon name={on ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={on ? a.color : colors.textMuted} />
                  <View style={{ flex: 1, paddingVertical: spacing.xs }}>
                    <AppText variant="label">{label}</AppText>
                    <AppText variant="caption" tone="muted">
                      {hint}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label={t("mobile.feed.reportNotesLabel", "Anything else? (optional)")}
            value={notes}
            onChangeText={(v) => setNotes(v.slice(0, 2000))}
            multiline
            placeholder={t("mobile.feed.reportNotesPlaceholder", "Add details that help the moderators")}
            hint={`${t.number(notes.length)}/${t.number(2000)}`}
          />
          <GradientButton title={t("mobile.feed.sendReport", "Send report")} loadingTitle={t("mobile.feed.sending", "Sending…")} loading={busy} disabled={!reason} gradient={[a.strong, a.deep]} onPress={() => void send()} />
          <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" color={colors.textMuted} onPress={close} />
        </ScrollView>
      </View>
    </Modal>
  );
}
