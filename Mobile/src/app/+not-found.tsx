import { router, Stack } from "expo-router";
import { useSession } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { pageArea, useTheme } from "@/theme";
import { AppText, Button, ColoredPage } from "@/ui";
import { StatusLayout } from "@/ui/StateViews";

/** "We couldn't find that": a gold serif question mark, then home or search. */
export default function NotFound() {
  const t = useT();
  const { gold } = useTheme();
  const signedIn = useSession((s) => s.status === "signedIn");
  return (
    <ColoredPage area={pageArea("index")}>
      <Stack.Screen options={{ title: t("mobile.auth.notFoundTitle", "Not found") }} />
      <StatusLayout
        art={
          <AppText display accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: 76, lineHeight: 70, paddingTop: 8, color: gold }}>
            ?
          </AppText>
        }
        title={t("mobile.auth.notFoundHeading", "We couldn't find that")}
        message={t("mobile.auth.notFoundLede", "It may have been moved or removed by its owner. Let's get you somewhere useful.")}
      >
        <Button title={t("mobile.auth.goToHome", "Go to home")} onPress={() => router.replace("/")} />
        {signedIn ? <Button title={t("mobile.auth.searchInstead", "Search instead")} variant="secondary" onPress={() => router.replace("/search")} /> : null}
      </StatusLayout>
    </ColoredPage>
  );
}
