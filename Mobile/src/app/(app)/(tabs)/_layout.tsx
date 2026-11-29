import type { ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { useDmUnread } from "@/features/messages";
import { useUnreadCount } from "@/features/notifications";
import { useTheme } from "@/theme";
import { Icon, type IconName } from "@/ui";

function tabIcon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => <Icon name={name} size={size} color={typeof color === "string" ? color : undefined} />;
}

/** Main tabs. Alerts and Profile draw their own Design.md headers. */
export default function TabsLayout() {
  const { colors } = useTheme();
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
      <Tabs.Screen name="index" options={{ title: "Feed", tabBarIcon: tabIcon("home") }} />
      <Tabs.Screen name="discover" options={{ title: "Discover", headerShown: false, tabBarIcon: tabIcon("explore") }} />
      <Tabs.Screen
        name="messages"
        options={{
          title: "Messages",
          tabBarIcon: tabIcon("chat-bubble-outline"),
          tabBarBadge: dmUnread > 0 ? (dmUnread > 99 ? "99+" : dmUnread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: colors.onDanger },
          tabBarAccessibilityLabel: dmUnread > 0 ? `Messages, ${dmUnread} unread` : "Messages",
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Alerts",
          headerShown: false,
          tabBarIcon: tabIcon("notifications-none"),
          tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: colors.onDanger },
          tabBarAccessibilityLabel: unread > 0 ? `Alerts, ${unread} unread` : "Alerts",
        }}
      />
      <Tabs.Screen name="profile" options={{ title: "Profile", headerShown: false, tabBarIcon: tabIcon("person-outline") }} />
    </Tabs>
  );
}
