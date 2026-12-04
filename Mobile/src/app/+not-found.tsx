import { router, Stack } from "expo-router";
import { useT } from "@/lib/i18n";
import { pageArea, useTheme } from "@/theme";
import { ColoredPage, EmptyState, Screen } from "@/ui";

export default function NotFound() {
  const t = useT();
  const { colors, spacing } = useTheme();
  return (
    <ColoredPage area={pageArea("index")}>
      <Screen contentStyle={{ justifyContent: "center", padding: spacing.lg }}>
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
    </ColoredPage>
  );
}
