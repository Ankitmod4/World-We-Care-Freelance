/**
 * "I need help now" result: a big calm card with the hotline, call / text
 * buttons, the emergency note, who was alerted and a few grounding steps.
 * Outside a chat room (no `onRetry`) nobody is alerted, so that part is left out.
 * The hotline from the server is US-only, so a local-resources line is always shown.
 */
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getT, msg, useT } from "@/lib/i18n";
import { alpha, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Emoji, GradientButton, Icon, toast } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

const STEPS = [
  { emoji: "🌬️", text: msg("mobile.chat.stepBreathe", "Breathe in for 4, hold for 4, breathe out slowly for 6. Repeat three times.") },
  { emoji: "🦶", text: msg("mobile.chat.stepGround", "Press your feet into the floor. Name 5 things you can see and 3 you can hear.") },
  { emoji: "💧", text: msg("mobile.chat.stepWater", "Sip some water. Loosen your shoulders and jaw.") },
  { emoji: "🫶", text: msg("mobile.chat.stepStay", "Stay with us here — you don't have to say anything until you're ready.") },
] as const;

export interface CrisisHelpSheetProps {
  visible: boolean;
  /** null while the alert is being sent. */
  result?: M.ChatPanicResponse | null;
  error?: string | null;
  onRetry?: () => void;
  onClose: () => void;
}

async function open(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    toast(getT()("mobile.chat.cantOpenDialer", "This device can't open that — dial 988 or your local emergency number."), "info");
  }
}

export function CrisisHelpSheet({ visible, result, error, onRetry, onClose }: CrisisHelpSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const status = useStatusColors();
  const t = useT();
  const a = useArea("chat");
  const insets = useSafeAreaInsets();
  const inRoom = !!onRetry;
  const hotline = result?.hotline;
  const n = result?.moderatorsAlerted ?? 0;
  const us = hotline?.region === "US";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.chat.closeHelp", "Close help")} />
      <View style={{ maxHeight: "92%", backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + spacing.md }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
          <View style={{ gap: spacing.xs }}>
            <AppText variant="page" accessibilityRole="header">
              {t("mobile.chat.notAlone", "You're not alone")}
            </AppText>
            {!inRoom ? (
              <AppText tone="muted">{t("mobile.chat.supportCourage", "Reaching out takes courage. If today is heavy, you don't have to carry it by yourself.")}</AppText>
            ) : result ? (
              <AppText tone="muted" accessibilityLiveRegion="polite">
                {n > 0
                  ? t.plural("mobile.chat.moderatorsAlerted", n, {
                      one: "We've let {count} moderator know. Someone will check in on the room soon.",
                      other: "We've let {count} moderators know. Someone will check in on the room soon.",
                    })
                  : t("mobile.chat.noModerators", "No room moderators are around right now, so please reach out to the people below — they're there 24/7.")}
              </AppText>
            ) : error ? (
              <AppText style={{ color: colors.danger }} accessibilityLiveRegion="assertive">
                {t("mobile.chat.alertFailed", "We couldn't alert the moderators: {error}", { error })}
              </AppText>
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <ActivityIndicator color={a.color} />
                <AppText tone="muted">{t("mobile.chat.alerting", "Letting the moderators know…")}</AppText>
              </View>
            )}
          </View>

          <View style={{ padding: spacing.lg, gap: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: alpha(a.color, "12") }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Icon name="support-agent" size={24} color={a.text} />
              <AppText variant="cardTitle" style={{ flex: 1 }}>
                {hotline?.name ?? t("mobile.chat.hotlineName", "988 Suicide & Crisis Lifeline")}
              </AppText>
            </View>
            <AppText>{hotline?.detail ?? t("mobile.chat.hotlineDetail", "Call or text 988 — free, confidential, 24/7.")}</AppText>
            {us || !hotline ? (
              <View style={{ gap: spacing.sm }}>
                <GradientButton
                  title={t("mobile.chat.call988", "Call 988")}
                  icon="call"
                  gradient={[a.strong, a.deep]}
                  onPress={() => void open("tel:988")}
                  accessibilityLabel={t("mobile.chat.call988A11y", "Call 988, the Suicide and Crisis Lifeline")}
                />
                <Button title={t("mobile.chat.text988", "Text 988")} icon="sms" variant="secondary" color={a.color} onPress={() => void open("sms:988")} accessibilityLabel={t("mobile.chat.text988", "Text 988")} />
              </View>
            ) : null}
            <AppText variant="caption" tone="muted">
              {t("mobile.chat.outsideUs", "Outside the US? Call your local emergency number, or find a free helpline in your country at findahelpline.com.")}
            </AppText>
            <Button title={t("mobile.chat.findHelpline", "Find a helpline")} icon="public" variant="ghost" size="sm" color={a.text} onPress={() => void open("https://findahelpline.com")} />
          </View>

          <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(status.fill.danger, "14") }}>
            <Icon name="emergency" size={20} color={status.text.danger} />
            <AppText variant="label" style={{ flex: 1, color: colors.text }}>
              {hotline?.emergency ?? t("mobile.chat.emergencyNote", "If you're in immediate danger, call your local emergency number.")}
            </AppText>
          </View>

          <View style={{ gap: spacing.sm }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              {t("mobile.chat.rightNowGently", "Right now, gently")}
            </AppText>
            {(inRoom ? STEPS : STEPS.slice(0, -1)).map((s) => (
              <View key={s.emoji} style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: alpha(a.color, "1F"), alignItems: "center", justifyContent: "center" }}>
                  <Emoji size={18}>{s.emoji}</Emoji>
                </View>
                <AppText style={{ flex: 1, paddingTop: spacing.xs }}>{t.msg(s.text)}</AppText>
              </View>
            ))}
          </View>

          {error && onRetry ? <Button title={t("mobile.chat.tryAlertingAgain", "Try alerting again")} variant="secondary" color={a.color} onPress={onRetry} /> : null}
          <Button title={inRoom ? t("mobile.chat.stayingInRoom", "I'm staying in the room") : t("mobile.chat.close", "Close")} variant="ghost" color={a.text} onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
