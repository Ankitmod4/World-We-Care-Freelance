/** "Room rules" sheet (from the room menu): description + the room's rules, one per line. */
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, Icon } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { roomRules, roomTitle } from "../format";

export function RoomRulesSheet({ room, visible, onClose }: { room: M.ChatRoomDetail; visible: boolean; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("chat");
  const insets = useSafeAreaInsets();
  const rules = roomRules(room.rulesText);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.chat.closeRules", "Close room rules")} />
      <View style={{ maxHeight: "85%", backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom + spacing.md }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
          <AppText variant="section" accessibilityRole="header">
            {t("mobile.chat.rulesTitle", "About {room}", { room: roomTitle(room) })}
          </AppText>
          {room.description ? <AppText tone="muted">{room.description}</AppText> : null}
          <View style={{ padding: spacing.md, gap: spacing.sm, borderRadius: radius.xl - 2, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: alpha(a.color, "0D") }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              {t("mobile.chat.roomRules", "Room rules")}
            </AppText>
            {rules.length ? (
              rules.map((r) => (
                <View key={r} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                  <Icon name="check-circle" size={18} color={a.text} />
                  <AppText style={{ flex: 1 }}>{r}</AppText>
                </View>
              ))
            ) : (
              <AppText tone="muted">{t("mobile.chat.noRoomRules", "No special rules here — just be kind, and keep it safe for everyone.")}</AppText>
            )}
          </View>
          {room.slowModeSeconds > 0 ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.chat.slowModeEvery", "🐢 Slow mode: one message every {seconds}s", { seconds: t.number(room.slowModeSeconds) })}
            </AppText>
          ) : null}
          {room.allowAnonymous ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.chat.anonAllowedNote", "🕶️ You can post anonymously here — your name and photo are hidden from other members.")}
            </AppText>
          ) : null}
          <Button title={t("mobile.chat.gotIt", "Got it")} variant="tonal" color={a.color} textColor={a.text} onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
