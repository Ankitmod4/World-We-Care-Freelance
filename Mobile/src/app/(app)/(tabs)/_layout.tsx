import { Tabs } from "expo-router";
import { useTheme } from "@/theme";
import { ColoredPage, pageLayout, PageLoader } from "@/ui";
import { pageArea } from "@/theme";

/**
 * Main tabs. Each screen draws its own header; the floating tab bar is drawn
 * once over the whole signed-in stack (features/menu TabBar), so the
 * navigator's own bar is hidden. Notifications is a tab without a button:
 * the bell in the Home and Discover headers opens it.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={() => null}
      screenLayout={({ route, children }) => (
        <ColoredPage area={pageArea(route.name)}>
          <PageLoader layout={pageLayout(route.name)} back={route.name === "notifications"}>
            {children}
          </PageLoader>
        </ColoredPage>
      )}
      screenOptions={{
        sceneStyle: { backgroundColor: colors.ground },
        headerShown: false,
        animation: "fade",
        // The old page fades out before the new one fades in, so their text never overlaps.
        sceneStyleInterpolator: ({ current }) => ({
          sceneStyle: { opacity: current.progress.interpolate({ inputRange: [-0.5, 0, 0.5], outputRange: [0, 1, 0], extrapolate: "clamp" }) },
        }),
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="notifications" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
