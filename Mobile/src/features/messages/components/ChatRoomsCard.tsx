import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";

/** Shortcut from the inbox to group chat rooms (built in src/app/(app)/chatrooms). */
export function ChatRoomsCard() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("messages");
  return (
    <Pressable
      onPress={() => router.push("/chatrooms")}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.messages.chatRooms", "Chat rooms")}
      accessibilityHint={t("mobile.messages.chatRoomsHint", "Opens themed group rooms")}
      style={({ pressed }) => ({ borderRadius: radius.xl - 2, overflow: "hidden", transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <LinearGradient
        colors={[a.strong, a.deep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, minHeight: 64 }}
      >
        <View
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.onHeroSoft, alignItems: "center", justifyContent: "center" }}
        >
          <AppText style={{ fontSize: 22, lineHeight: 28 }} accessibilityElementsHidden importantForAccessibility="no">
            🏠
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: colors.onHero }}>{t("mobile.messages.chatRooms", "Chat rooms")}</AppText>
          <AppText variant="caption" numberOfLines={1} style={{ color: colors.onHeroMuted }}>
            {t("mobile.messages.chatRoomsBlurb", "Join a themed room and talk with the community")}
          </AppText>
        </View>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: alpha(a.second, "55"), alignItems: "center", justifyContent: "center" }}>
          <Icon name="chevron-right" size={22} color={colors.onHero} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}
