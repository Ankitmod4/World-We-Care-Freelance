/**
 * "I need help now" result: a big calm card with the hotline, call / text
 * buttons, the emergency note, who was alerted and a few grounding steps.
 * The hotline from the server is US-only, so a local-resources line is always shown.
 */
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, GradientButton, Icon, toast } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

const STEPS = [
  { emoji: "🌬️", text: "Breathe in for 4, hold for 4, breathe out slowly for 6. Repeat three times." },
  { emoji: "🦶", text: "Press your feet into the floor. Name 5 things you can see and 3 you can hear." },
  { emoji: "💧", text: "Sip some water. Loosen your shoulders and jaw." },
  { emoji: "🫶", text: "Stay with us here — you don't have to say anything until you're ready." },
] as const;

export interface CrisisHelpSheetProps {
  visible: boolean;
  /** null while the alert is being sent. */
  result: M.ChatPanicResponse | null;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
}

async function open(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    toast("This device can't open that — dial 988 or your local emergency number.", "info");
  }
}

export function CrisisHelpSheet({ visible, result, error, onRetry, onClose }: CrisisHelpSheetProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("chat");
  const insets = useSafeAreaInsets();
  const hotline = result?.hotline;
  const n = result?.moderatorsAlerted ?? 0;
  const us = hotline?.region === "US";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close help" />
      <View style={{ maxHeight: "92%", backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + spacing.md }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
          <View style={{ gap: spacing.xs }}>
            <AppText variant="page" accessibilityRole="header">
              You're not alone 🫶
            </AppText>
            {result ? (
              <AppText tone="muted" accessibilityLiveRegion="polite">
                {n > 0
                  ? `We've let ${n} moderator${n === 1 ? "" : "s"} know. Someone will check in on the room soon.`
                  : "No room moderators are around right now, so please reach out to the people below — they're there 24/7."}
              </AppText>
            ) : error ? (
              <AppText style={{ color: colors.danger }} accessibilityLiveRegion="assertive">
                We couldn't alert the moderators: {error}
              </AppText>
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <ActivityIndicator color={a.color} />
                <AppText tone="muted">Letting the moderators know…</AppText>
              </View>
            )}
          </View>

          <View style={{ padding: spacing.lg, gap: spacing.md, borderRadius: radius.xl, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: alpha(a.color, "12") }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Icon name="support-agent" size={24} color={a.text} />
              <AppText variant="cardTitle" style={{ flex: 1 }}>
                {hotline?.name ?? "988 Suicide & Crisis Lifeline"}
              </AppText>
            </View>
            <AppText>{hotline?.detail ?? "Call or text 988 — free, confidential, 24/7."}</AppText>
            {us || !hotline ? (
              <View style={{ gap: spacing.sm }}>
                <GradientButton title="Call 988" icon="call" gradient={[a.strong, a.deep]} onPress={() => void open("tel:988")} accessibilityLabel="Call 988, the Suicide and Crisis Lifeline" />
                <Button title="Text 988" icon="sms" variant="secondary" color={a.color} onPress={() => void open("sms:988")} accessibilityLabel="Text 988" />
              </View>
            ) : null}
            <AppText variant="caption" tone="muted">
              Outside the US? Call your local emergency number, or find a free helpline in your country at findahelpline.com.
            </AppText>
          </View>

          <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors.danger, "14") }}>
            <Icon name="emergency" size={20} color={statusColors.danger} />
            <AppText variant="label" style={{ flex: 1, color: colors.text }}>
              {hotline?.emergency ?? "If you're in immediate danger, call your local emergency number."}
            </AppText>
          </View>

          <View style={{ gap: spacing.sm }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              Right now, gently
            </AppText>
            {STEPS.map((s) => (
              <View key={s.emoji} style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: alpha(a.color, "1F"), alignItems: "center", justifyContent: "center" }}>
                  <AppText style={{ fontSize: 18, lineHeight: 22 }} accessibilityElementsHidden importantForAccessibility="no">
                    {s.emoji}
                  </AppText>
                </View>
                <AppText style={{ flex: 1, paddingTop: spacing.xs }}>{s.text}</AppText>
              </View>
            ))}
          </View>

          {error ? <Button title="Try alerting again" variant="secondary" color={a.color} onPress={onRetry} /> : null}
          <Button title="I'm staying in the room" variant="ghost" color={a.text} onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
