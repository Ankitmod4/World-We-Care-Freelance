import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Icon, useCardLook } from "@/ui";

/** Empty inbox from the designs: glass card, gold chat bubble, serif title, gold + glass buttons. */
export function MessagesEmpty({ onStart, onBrowse }: { onStart: () => void; onBrowse: () => void }) {
  const { spacing, typography, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={[card, { alignItems: "center", gap: spacing.sm, paddingTop: spacing.xxl, paddingBottom: spacing.xxl, paddingHorizontal: spacing.xl, marginTop: spacing.lg }]}>
      <Icon name="chat-bubble-outline" size={34} color={gold} />
      <AppText style={[typography.emptyTitle, { marginTop: spacing.xs }]} align="center" accessibilityRole="header">
        {t("mobile.messages.emptyTitle", "No messages yet")}
      </AppText>
      <AppText tone="muted" align="center" style={{ fontSize: 14.5, lineHeight: 21 }}>
        {t("mobile.messages.emptyMessage2", "A kind word goes a long way. Say hello to someone whose post moved you.")}
      </AppText>
      <Button title={t("mobile.messages.emptyAction", "Start a conversation")} onPress={onStart} style={{ marginTop: spacing.md, alignSelf: "stretch" }} />
      <Button title={t("mobile.messages.browseRooms", "Browse chat rooms")} variant="secondary" onPress={onBrowse} style={{ alignSelf: "stretch" }} />
    </View>
  );
}
