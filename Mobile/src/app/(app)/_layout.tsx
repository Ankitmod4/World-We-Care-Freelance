/**
 * Signed-in area. Tabs live in (tabs); every other signed-in screen
 * (compose, settings, later post detail, chat room…) is pushed on top of them.
 */
import { Stack } from "expo-router";
import { useTheme } from "@/theme";

export const unstable_settings = { anchor: "(tabs)" };

export default function AppLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.ground },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: "600" },
        contentStyle: { backgroundColor: colors.ground },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="compose" options={{ presentation: "modal", headerShown: false }} />
      <Stack.Screen name="settings" options={{ title: "Settings" }} />
    </Stack>
  );
}
