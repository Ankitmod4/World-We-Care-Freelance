/**
 * Report a help request or incident (POST /api/user/cavalry/requests/[id]/report).
 * The same bottom sheet as the feed's ReportSheet, with the request reasons
 * (fake, puts someone in danger, shows someone without consent, spam, other)
 * and notes up to 1000 characters.
 */
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField, toast } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";
import { AID_LIMITS, AID_REPORT_REASONS } from "../labels";

export interface AidReportSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSubmit: (b: Cv.AidReportRequest) => Promise<Cv.AidReportResponse>;
  /** Called once the report went through (or was already there). */
  onReported?: () => void;
}

export function AidReportSheet({ visible, title, onClose, onSubmit, onReported }: AidReportSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("danger");
  const insets = useSafeAreaInsets();
  const t = useT();
  const [reason, setReason] = useState<Cv.AidReportReason | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const max = AID_LIMITS.reportNotesMax;

  const close = () => {
    setReason(null);
    setNotes("");
    onClose();
  };

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    try {
      const r = await onSubmit({ reason, ...(notes.trim() ? { notes: notes.trim().slice(0, max) } : {}) });
      toast(
        r.alreadyReported
          ? t("mobile.cavalry.req.reportDuplicate", "You've already reported this. Thanks, the team has it.")
          : t("mobile.cavalry.req.reportThanks", "Thanks. Our moderators will take a look."),
        "success",
      );
      onReported?.();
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
            {title}
          </AppText>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("mobile.feed.close", "Close")}>
            <Icon name="close" size={22} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
          <AppText variant="caption" tone="muted">
            {t("mobile.cavalry.req.reportPrivate", "Reports are private. The author isn't told who reported it. If someone is in danger right now, call your local emergency number first.")}
          </AppText>
          <View accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
            {AID_REPORT_REASONS.map((r) => {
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
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.md,
                    minHeight: 52,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: 1.5,
                    borderColor: on ? a.color : colors.border,
                    backgroundColor: on ? alpha(a.color, "12") : "transparent",
                  }}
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
            onChangeText={(v) => setNotes(v.slice(0, max))}
            multiline
            placeholder={t("mobile.feed.reportNotesPlaceholder", "Add details that help the moderators")}
            hint={`${t.number(notes.length)}/${t.number(max)}`}
          />
          <GradientButton
            title={t("mobile.feed.sendReport", "Send report")}
            loadingTitle={t("mobile.feed.sending", "Sending…")}
            loading={busy}
            disabled={!reason}
            gradient={[a.strong, a.deep]}
            onPress={() => void send()}
          />
          <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" color={colors.textMuted} onPress={close} />
        </ScrollView>
      </View>
    </Modal>
  );
}
