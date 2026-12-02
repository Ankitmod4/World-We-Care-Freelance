import { router, Stack } from "expo-router";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { EmptyState, Screen } from "@/ui";

export default function NotFound() {
  const t = useT();
  const { colors, spacing } = useTheme();
  return (
    <Screen contentStyle={{ justifyContent: "center", gap: spacing.lg }}>
      <Stack.Screen options={{ title: t("mobile.auth.notFoundTitle", "Not found") }} />
      <EmptyState
        emoji="🧭"
        title={t("mobile.auth.notFoundMessage", "This screen doesn't exist.")}
        message={t("mobile.auth.notFoundHint", "The link may be old, or the page has moved.")}
        color={colors.brand}
        actionLabel={t("mobile.auth.goHome", "Go home")}
        onAction={() => router.replace("/")}
      />
    </Screen>
  );
}
