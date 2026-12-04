import { useWindowDimensions, type ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDmUnread } from "@/features/messages";
import { useUnreadCount } from "@/features/notifications";
import { useT } from "@/lib/i18n";
import { pageArea, PageColorContext, pagePalette, useTheme } from "@/theme";
import { Icon, pageLayout, PageLoader, type IconName } from "@/ui";

function tabIcon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => <Icon name={name} size={size} color={typeof color === "string" ? color : undefined} />;
}

/** Main tabs. Each screen draws its own Design.md header. */
export default function TabsLayout() {
  const { colors, scheme } = useTheme();
  const t = useT();
  const unread = useUnreadCount();
  const dmUnread = useDmUnread();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const labels = [t("mobile.tabs.feed", "Feed"), t("mobile.tabs.discover", "Discover"), t("mobile.tabs.messages", "Messages"), t("mobile.tabs.alerts", "Alerts"), t("mobile.tabs.profile", "Profile")];
  // Labels stay on one line, so shrink them all until the longest fits its fifth of the bar (any language, any phone).
  const longest = Math.max(...labels.map((l) => l.length));
  const labelSize = Math.max(9, Math.min(12 * Math.min(fontScale, 1.3), (width / labels.length - 12) / (longest * 0.6)));

  return (
    <Tabs
      screenLayout={({ route, children }) => (
        <PageColorContext.Provider value={pageArea(route.name)}>
          <PageLoader layout={pageLayout(route.name)} back={route.name === "discover"}>{children}</PageLoader>
        </PageColorContext.Provider>
      )}
      screenOptions={({ route }) => {
        const area = pageArea(route.name);
        const bar = area ? pagePalette(area, scheme) : colors;
        return {
          sceneStyle: { backgroundColor: area ? "transparent" : colors.ground },
          // Every tab draws its own Design.md page header.
          headerShown: false,
          animation: "fade",
          // The old page fades out before the new one fades in, so their text never overlaps.
          sceneStyleInterpolator: ({ current }) => ({
            sceneStyle: { opacity: current.progress.interpolate({ inputRange: [-0.5, 0, 0.5], outputRange: [0, 1, 0], extrapolate: "clamp" }) },
          }),
          // Tall enough for icon + label on every platform (the default 49pt clips the label on web).
          tabBarStyle: { backgroundColor: bar.surface, borderTopColor: bar.border, height: 68 + insets.bottom, paddingTop: 4, paddingBottom: Math.max(insets.bottom, 6) },
          tabBarActiveTintColor: bar.brand,
          tabBarInactiveTintColor: bar.textMuted,
          tabBarAllowFontScaling: false,
          tabBarLabelStyle: { fontSize: labelSize, lineHeight: labelSize + 4, fontWeight: "600" },
        };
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
