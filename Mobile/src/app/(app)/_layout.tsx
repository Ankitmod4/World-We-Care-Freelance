/**
 * Signed-in area. Tabs live in (tabs); every other signed-in screen
 * (profile, settings, journal…) is pushed on top of them from here.
 * Screens draw their own Design.md header (PageHeader), so the native
 * stack header is hidden.
 *
 * The floating tab bar (features/menu) is drawn once, over the whole stack;
 * pages that show it leave room for it at the bottom (BottomBarSpace).
 *
 * Push notifications are mounted here — signed-in area only — so the token
 * is refreshed, taps are routed, and the one-time primer card can appear.
 */
import { View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TabBar, tabBarSpace, useTopRoute } from "@/features/menu";
import { PushPrimer, usePushNotifications } from "@/features/notifications";
import { pageArea, pageScheme, palettes, SchemeContext, useTheme } from "@/theme";
import { BottomBarSpace, ColoredPage, menuTransition, pageLayout, PageLoader, pageTransition, sheetTransition, StackPage } from "@/ui";

export const unstable_settings = { initialRouteName: "(tabs)" };

export default function AppLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // The open page's own look, when it doesn't follow the member's theme.
  const fixed = pageScheme(useTopRoute());
  usePushNotifications();
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <Stack
        screenOptions={({ route }) => {
          const own = pageScheme(route.name);
          return { headerShown: false, ...pageTransition, contentStyle: { backgroundColor: own ? palettes[own].ground : colors.ground } };
        }}
        screenLayout={({ route, navigation, children }) => {
          // The tabs load one by one, in (tabs)/_layout.
          const page = route.name === "(tabs)" ? children : <PageLoader layout={pageLayout(route.name)} back={route.name !== "menu"}>{children}</PageLoader>;
          return (
            <StackPage navigation={navigation} routeKey={route.key}>
              <SchemeContext.Provider value={pageScheme(route.name)}>
                <BottomBarSpace.Provider value={tabBarSpace(route.name, insets.bottom)}>
                  {route.name === "(tabs)" ? page : <ColoredPage area={pageArea(route.name)}>{page}</ColoredPage>}
                </BottomBarSpace.Provider>
              </SchemeContext.Provider>
            </StackPage>
          );
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="menu" options={menuTransition} />
        <Stack.Screen name="profile-edit" options={sheetTransition} />
        <Stack.Screen name="journal/entry" options={sheetTransition} />
        <Stack.Screen name="progress/streak" options={sheetTransition} />
        <Stack.Screen name="post/new" options={sheetTransition} />
        <Stack.Screen name="post/share" options={sheetTransition} />
        <Stack.Screen name="gratitude/new" options={sheetTransition} />
        <Stack.Screen name="confessions/new" options={sheetTransition} />
        <Stack.Screen name="cavalry/requests/new" options={sheetTransition} />
        <Stack.Screen name="education/teach/new" options={sheetTransition} />
        <Stack.Screen name="education/teach/profile" options={sheetTransition} />
        <Stack.Screen name="support/new" options={sheetTransition} />
        <Stack.Screen name="messages/[userId]" />
        <Stack.Screen name="messages/new" options={sheetTransition} />
        <Stack.Screen name="places/new" options={sheetTransition} />
        <Stack.Screen name="town-heroes/new" options={sheetTransition} />
      </Stack>
      <TabBar />
      {fixed ? <StatusBar style={fixed === "dark" ? "light" : "dark"} /> : null}
      <PushPrimer />
    </View>
  );
}
