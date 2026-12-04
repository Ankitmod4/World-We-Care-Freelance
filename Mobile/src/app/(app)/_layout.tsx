/**
 * Signed-in area. Tabs live in (tabs); every other signed-in screen
 * (profile, settings, journal…) is pushed on top of them from here.
 * Screens draw their own Design.md header (PageHeader), so the native
 * stack header is hidden.
 *
 * The tabs and every menu destination sit under the app's top bar (features/menu).
 *
 * Push notifications are mounted here — signed-in area only — so the token
 * is refreshed, taps are routed, and the one-time primer card can appear.
 */
import { View } from "react-native";
import { Stack } from "expo-router";
import { hasTopBar, WithTopBar } from "@/features/menu";
import { PushPrimer, usePushNotifications } from "@/features/notifications";
import { pageArea, useTheme } from "@/theme";
import { ColoredPage, pageLayout, PageLoader, pageTransition, sheetTransition, StackPage } from "@/ui";

export const unstable_settings = { initialRouteName: "(tabs)" };

export default function AppLayout() {
  const { colors } = useTheme();
  usePushNotifications();
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <Stack
        screenOptions={{ headerShown: false, ...pageTransition, contentStyle: { backgroundColor: colors.ground } }}
        screenLayout={({ route, navigation, children }) => {
          // The tabs load one by one, in (tabs)/_layout.
          const page = route.name === "(tabs)" ? children : <PageLoader layout={pageLayout(route.name)} back={route.name !== "menu"}>{children}</PageLoader>;
          return (
            <StackPage navigation={navigation} routeKey={route.key}>
              {hasTopBar(route.name) ? <WithTopBar route={route.name}>{page}</WithTopBar> : <ColoredPage area={pageArea(route.name)}>{page}</ColoredPage>}
            </StackPage>
          );
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="menu" options={{ animation: "slide_from_left" }} />
        <Stack.Screen name="profile-edit" options={sheetTransition} />
        <Stack.Screen name="journal/entry" options={sheetTransition} />
        <Stack.Screen name="progress/streak" options={sheetTransition} />
        <Stack.Screen name="post/new" options={sheetTransition} />
        <Stack.Screen name="gratitude/new" options={sheetTransition} />
        <Stack.Screen name="messages/[userId]" />
        <Stack.Screen name="messages/new" options={sheetTransition} />
        <Stack.Screen name="places/new" options={sheetTransition} />
        <Stack.Screen name="town-heroes/new" options={sheetTransition} />
      </Stack>
      <PushPrimer />
    </View>
  );
}
