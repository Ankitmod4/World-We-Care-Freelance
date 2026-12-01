/**
 * Signed-in area. Tabs live in (tabs); every other signed-in screen
 * (profile, settings, journal…) is pushed on top of them from here.
 * Screens draw their own Design.md header (PageHeader), so the native
 * stack header is hidden.
 *
 * Push notifications are mounted here — signed-in area only — so the token
 * is refreshed, taps are routed, and the one-time primer card can appear.
 */
import { View } from "react-native";
import { Stack } from "expo-router";
import { PushPrimer, usePushNotifications } from "@/features/notifications";
import { useTheme } from "@/theme";

export const unstable_settings = { initialRouteName: "(tabs)" };

export default function AppLayout() {
  const { colors } = useTheme();
  usePushNotifications();
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="profile-edit" options={{ presentation: "modal" }} />
        <Stack.Screen name="journal/entry" options={{ presentation: "modal" }} />
        <Stack.Screen name="progress/streak" options={{ presentation: "modal" }} />
        <Stack.Screen name="post/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="gratitude/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="messages/[userId]" />
        <Stack.Screen name="messages/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="places/new" options={{ presentation: "modal" }} />
        <Stack.Screen name="town-heroes/new" options={{ presentation: "modal" }} />
      </Stack>
      <PushPrimer />
    </View>
  );
}
