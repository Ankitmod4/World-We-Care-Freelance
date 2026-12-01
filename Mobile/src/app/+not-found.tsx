import { Link, Stack } from "expo-router";
import { useT } from "@/lib/i18n";
import { AppText, Screen } from "@/ui";

export default function NotFound() {
  const t = useT();
  return (
    <Screen contentStyle={{ alignItems: "center", justifyContent: "center", gap: 16 }}>
      <Stack.Screen options={{ title: t("mobile.auth.notFoundTitle", "Not found") }} />
      <AppText variant="heading">{t("mobile.auth.notFoundMessage", "This screen doesn't exist.")}</AppText>
      <Link href="/">
        <AppText tone="brand">{t("mobile.auth.goHome", "Go home")}</AppText>
      </Link>
    </Screen>
  );
}
