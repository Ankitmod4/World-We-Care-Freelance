import { useRef, type ComponentRef } from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { GlassTabBar, useTabBarSpace } from "@/navigation/GlassTabBar";
import { useTheme } from "@/theme";
import { BlurTargetView } from "@/ui";

/**
 * Main tabs (Ankit's five): Feed · Discover · Messages · Alerts · Profile.
 *
 * The navigator's own tab bar is switched off; the floating GlassTabBar is
 * drawn here instead, AFTER a BlurTargetView that wraps every tab screen.
 * That ordering is what lets Android blur the content under the bar
 * (expo-blur SDK 58). Unread badges come from Ankit's hooks inside the bar.
 *
 * Screens that haven't had their Calm Glass pass yet keep Ankit's headers
 * and stop above the floating bar (`sceneStyle.paddingBottom`), so nothing
 * of theirs is hidden under it. A converted screen opts out and scrolls
 * under the bar itself, padding with useTabBarSpace().
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const target = useRef<ComponentRef<typeof View>>(null);
  const tabSpace = useTabBarSpace();

  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <BlurTargetView ref={target} style={{ flex: 1 }}>
        <Tabs
          tabBar={() => null}
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            sceneStyle: { backgroundColor: colors.ground, paddingBottom: tabSpace },
          }}
        >
          <Tabs.Screen name="index" options={{ title: "Feed" }} />
          <Tabs.Screen name="discover" options={{ title: "Discover", headerShown: false }} />
          <Tabs.Screen name="messages" options={{ title: "Messages" }} />
          <Tabs.Screen name="notifications" options={{ title: "Alerts", headerShown: false }} />
          <Tabs.Screen name="profile" options={{ title: "Profile", headerShown: false }} />
        </Tabs>
      </BlurTargetView>
      <GlassTabBar blurTarget={target} />
    </View>
  );
}
