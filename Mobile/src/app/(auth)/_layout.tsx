import { Stack } from "expo-router";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";

/** Signed-out users land on login first. */
export const unstable_settings = { initialRouteName: "login" };

export default function AuthLayout() {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.ground },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.ground },
      }}
    >
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="signup" options={{ headerShown: false, title: t("mobile.auth.signupHeader", "Create account") }} />
      <Stack.Screen name="forgot-password" options={{ headerShown: false, title: t("mobile.auth.forgotHeader", "Reset password") }} />
      <Stack.Screen name="reset-password" options={{ headerShown: false, title: t("mobile.auth.resetHeader", "New password") }} />
    </Stack>
  );
}
