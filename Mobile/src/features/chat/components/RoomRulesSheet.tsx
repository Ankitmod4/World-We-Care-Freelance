/** "Room rules" sheet (from the room menu): description + the room's rules, one per line. */
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Icon, useCardLook } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { roomRules, roomTitle } from "../format";

export function RoomRulesSheet({ room, visible, onClose }: { room: M.ChatRoomDetail; visible: boolean; onClose: () => void }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const insets = useSafeAreaInsets();
  const rules = roomRules(room.rulesText);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("mobile.chat.closeRules", "Close room rules")} />
      <View style={{ maxHeight: "85%", backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + spacing.md }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
          <AppText variant="section" accessibilityRole="header">
            {t("mobile.chat.rulesTitle", "About {room}", { room: roomTitle(room) })}
          </AppText>
          {room.description ? <AppText tone="muted">{room.description}</AppText> : null}
          <View style={[card, { padding: spacing.lg, gap: spacing.sm }]}>
            <AppText variant="micro" style={{ color: gold, textTransform: "uppercase" }}>
              {t("mobile.chat.roomRules", "Room rules")}
            </AppText>
            {rules.length ? (
              rules.map((r) => (
                <View key={r} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                  <Icon name="check-circle" size={18} color={gold} />
                  <AppText style={{ flex: 1 }}>{r}</AppText>
                </View>
              ))
            ) : (
              <AppText tone="muted">{t("mobile.chat.noRoomRules", "No special rules here — just be kind, and keep it safe for everyone.")}</AppText>
            )}
          </View>
          {room.slowModeSeconds > 0 ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.chat.slowModeEvery", "Slow mode: one message every {seconds}s", { seconds: t.number(room.slowModeSeconds) })}
            </AppText>
          ) : null}
          {room.allowAnonymous ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.chat.anonAllowedNote", "You can post anonymously here — your name and photo are hidden from other members.")}
            </AppText>
          ) : null}
          <Button title={t("mobile.chat.gotIt", "Got it")} onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}
