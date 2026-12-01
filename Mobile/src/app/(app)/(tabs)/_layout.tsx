import { useRef, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";
import { Tabs } from "expo-router";
import { GlassTabBar } from "@/navigation/GlassTabBar";
import { useTheme } from "@/theme";
import { BlurTargetView, GlassBar } from "@/ui";

/**
 * Main tabs: Feed · Messages · Alerts · Profile.
 *
 * The navigator's own tab bar is switched off; the floating GlassTabBar is
 * drawn here instead, AFTER a BlurTargetView that wraps every tab screen.
 * That ordering is what lets Android blur the content under the bar
 * (expo-blur SDK 58). Screens scroll under it and pad with useTabBarSpace().
 *
 * The Feed draws its own blurred header. The other tabs use the navigator
 * header on a frosted GlassBar until each gets its own page pass.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const target = useRef<ComponentRef<typeof View>>(null);

  return (
    <View style={{ flex: 1 }}>
      <BlurTargetView ref={target} style={{ flex: 1 }}>
        <Tabs
          tabBar={() => null}
          screenOptions={{
            headerTintColor: colors.text,
            headerShadowVisible: false,
            headerStyle: { backgroundColor: "transparent" },
            headerBackground: () => <GlassBar edge="bottom" style={StyleSheet.absoluteFill} />,
            headerTitleStyle: { fontWeight: "600" },
            sceneStyle: { backgroundColor: "transparent" },
          }}
        >
          <Tabs.Screen name="feed" options={{ title: "Feed", headerShown: false }} />
          <Tabs.Screen name="messages" options={{ title: "Messages" }} />
          <Tabs.Screen name="notifications" options={{ title: "Alerts" }} />
          <Tabs.Screen name="profile" options={{ title: "Profile" }} />
        </Tabs>
      </BlurTargetView>
      <GlassTabBar blurTarget={target} />
    </View>
  );
}
