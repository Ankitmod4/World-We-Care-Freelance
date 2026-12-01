import type { ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { useDmUnread } from "@/features/messages";
import { useUnreadCount } from "@/features/notifications";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Icon, type IconName } from "@/ui";

function tabIcon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => <Icon name={name} size={size} color={typeof color === "string" ? color : undefined} />;
}

/** Main tabs. Alerts and Profile draw their own Design.md headers. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const t = useT();
  const unread = useUnreadCount();
  const dmUnread = useDmUnread();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("mobile.tabs.feed", "Feed"), tabBarIcon: tabIcon("home") }} />
      <Tabs.Screen name="discover" options={{ title: t("mobile.tabs.discover", "Discover"), headerShown: false, tabBarIcon: tabIcon("explore") }} />
      <Tabs.Screen
        name="messages"
        options={{
          title: t("mobile.tabs.messages", "Messages"),
          tabBarIcon: tabIcon("chat-bubble-outline"),
          tabBarBadge: dmUnread > 0 ? (dmUnread > 99 ? "99+" : dmUnread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: colors.onDanger },
          tabBarAccessibilityLabel:
            dmUnread > 0 ? t("mobile.tabs.messagesUnreadA11y", "Messages, {count} unread", { count: dmUnread }) : t("mobile.tabs.messages", "Messages"),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: t("mobile.tabs.alerts", "Alerts"),
          headerShown: false,
          tabBarIcon: tabIcon("notifications-none"),
          tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: colors.onDanger },
          tabBarAccessibilityLabel: unread > 0 ? t("mobile.tabs.alertsUnreadA11y", "Alerts, {count} unread", { count: unread }) : t("mobile.tabs.alerts", "Alerts"),
        }}
      />
      <Tabs.Screen name="profile" options={{ title: t("mobile.tabs.profile", "Profile"), headerShown: false, tabBarIcon: tabIcon("person-outline") }} />
    </Tabs>
  );
}
