/**
 * Signed-in area. Tabs live in (tabs); every other signed-in screen
 * (profile, settings, journal…) is pushed on top of them from here.
 * Screens draw their own Design.md header (PageHeader), so the native
 * stack header is hidden.
 */
import { Stack } from "expo-router";
import { useTheme } from "@/theme";

export const unstable_settings = { initialRouteName: "(tabs)" };

export default function AppLayout() {
  const { colors } = useTheme();
  return (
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
  );
}
