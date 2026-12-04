import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme, useTileLook } from "@/theme";
import { AppText, Emoji, Icon } from "@/ui";

/** Shortcut from the inbox to group chat rooms (built in src/app/(app)/chatrooms). */
export function ChatRoomsCard() {
  const { spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("messages");
  const look = useTileLook(a.color, [a.strong, a.deep]);
  return (
    <Pressable
      onPress={() => router.push("/chatrooms")}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.messages.chatRooms", "Chat rooms")}
      accessibilityHint={t("mobile.messages.chatRoomsHint", "Opens themed group rooms")}
      style={({ pressed }) => ({ borderRadius: radius.xl - 2, overflow: "hidden", transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <LinearGradient
        colors={look.fill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, minHeight: 64 }}
      >
        <View
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: look.disc, alignItems: "center", justifyContent: "center" }}
        >
          <Emoji size={22} color={look.icon}>
            💬
          </Emoji>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="cardTitle" style={{ color: look.title }}>{t("mobile.messages.chatRooms", "Chat rooms")}</AppText>
          <AppText variant="caption" style={{ color: look.body }}>
            {t("mobile.messages.chatRoomsBlurb", "Join a themed room and talk with the community")}
          </AppText>
        </View>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: alpha(a.second, "55"), alignItems: "center", justifyContent: "center" }}>
          <Icon name="chevron-right" size={22} color={look.chevron} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}
