import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, TextField, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { placesApi } from "../api";
import { PLACE_REPORT_KINDS } from "../format";

const NOTES_MAX = 2000;

export interface ReportPlaceSheetProps {
  visible: boolean;
  placeId: string;
  placeName: string;
  onClose: () => void;
}

/** "Report a problem": the six reasons + optional notes (≤2000). One open report per member per place. */
export function ReportPlaceSheet({ visible, placeId, placeName, onClose }: ReportPlaceSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("places");
  const insets = useSafeAreaInsets();
  const t = useT();
  const [kind, setKind] = useState<PM.PlaceReportKind | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    setKind(null);
    setNotes("");
    onClose();
  };

  const send = async () => {
    if (!kind) {
      toast(t("mobile.places.reportPickKind", "Pick what's wrong"), "error");
      return;
    }
    setBusy(true);
    try {
      const r = await placesApi.report(placeId, { kind, notes: notes.trim() ? notes.trim().slice(0, NOTES_MAX) : null });
      toast(
        r.updated
          ? t("mobile.places.reportUpdated", "Thanks — we've updated your earlier report. 🙏")
          : t("mobile.places.reportSent", "Thanks — a moderator will check this listing. 🙏"),
        "success",
      );
      close();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={close} accessibilityLabel={t("mobile.places.close", "Close")} accessibilityRole="button" />
      <View style={{ maxHeight: "88%", backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.lg, paddingBottom: spacing.sm }}>
          <AppText style={{ fontSize: 22, lineHeight: 28 }} accessibilityElementsHidden importantForAccessibility="no">
            🚩
          </AppText>
          <View style={{ flex: 1 }}>
            <AppText variant="section">{t("mobile.places.reportTitle", "Report a problem")}</AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {placeName}
            </AppText>
          </View>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("mobile.places.close", "Close")} style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={22} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
          <AppText variant="label">{t("mobile.places.reportWhatsWrong", "What's wrong?")}</AppText>
          <View accessibilityRole="radiogroup" style={{ gap: spacing.xs }}>
            {PLACE_REPORT_KINDS.map((k) => {
              const on = kind === k.value;
              const label = t.msg(k.label);
              return (
                <Pressable
                  key={k.value}
                  onPress={() => setKind(k.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={label}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.md,
                    minHeight: 50,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: 1.5,
                    borderColor: on ? a.color : colors.border,
                    backgroundColor: on ? alpha(a.color, "14") : "transparent",
                  }}
                >
                  <Icon name={on ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={on ? a.text : colors.textMuted} />
                  <AppText accessibilityElementsHidden importantForAccessibility="no">
                    {k.emoji}
                  </AppText>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label={t("mobile.places.reportNotes", "Notes (optional)")}
            value={notes}
            onChangeText={(v) => setNotes(v.slice(0, NOTES_MAX))}
            multiline
            placeholder={t("mobile.places.reportNotesPlaceholder", "e.g. Now at 4 Quay St, open Mondays only")}
            hint={t("mobile.places.charCount", "{used}/{max}", { used: t.number(notes.length), max: t.number(NOTES_MAX) })}
            style={{ minHeight: 96, textAlignVertical: "top" }}
          />
          <GradientButton
            title={t("mobile.places.reportSend", "Send report")}
            icon="send"
            loadingTitle={t("mobile.places.sending", "Sending…")}
            loading={busy} disabled={!kind} gradient={[a.strong, a.deep]} onPress={() => void send()} />
          <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" color={colors.textMuted} onPress={close} />
        </ScrollView>
      </View>
    </Modal>
  );
}
