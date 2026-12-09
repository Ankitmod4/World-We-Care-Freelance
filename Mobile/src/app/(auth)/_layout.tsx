import { Stack } from "expo-router";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { pageTransition } from "@/ui";

/** Signed-out users land on the Welcome page first (index). */
export const unstable_settings = { initialRouteName: "index" };

export default function AuthLayout() {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Stack screenOptions={{ headerShown: false, ...pageTransition, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" options={{ title: t("mobile.auth.logIn", "Log in") }} />
      <Stack.Screen name="signup" options={{ title: t("mobile.auth.joinHeader", "Join") }} />
      <Stack.Screen name="forgot-password" options={{ title: t("mobile.auth.forgotHeader", "Reset password") }} />
    </Stack>
  );
}
