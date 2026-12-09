/** What shows in place of a screen (or the whole app) that hit an unexpected error. */
import { View } from "react-native";
import { router, type ErrorBoundaryProps } from "expo-router";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Button } from "./Button";
import { PageBackground } from "./PageBackground";
import { StatusLayout, StatusTile } from "./StateViews";

function Crash({ retry, back }: { retry: ErrorBoundaryProps["retry"]; back?: boolean }) {
  const t = useT();
  const again = () => {
    // Saved data may be what broke the page, so it loads fresh.
    queryClient.removeQueries({ type: "inactive" });
    void retry();
  };
  return (
    <StatusLayout
      art={<StatusTile emoji="🌱" size={90} />}
      title={t("mobile.ui.crashTitle", "Something went wrong")}
      message={t("mobile.ui.crashMessage", "This page ran into a problem. Trying again usually fixes it.")}
    >
      <Button title={t("mobile.ui.tryAgain", "Try again")} onPress={again} />
      {back ? <Button title={t("mobile.ui.goBack", "Go back")} variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : null}
    </StatusLayout>
  );
}

/** One screen failed: the top bar and tabs around it keep working. */
export function ScreenCrash({ retry }: ErrorBoundaryProps) {
  return <Crash retry={retry} back />;
}

/** The app's own frame failed. Sits above every provider, so it can't rely on any. */
export function AppCrash({ retry }: ErrorBoundaryProps) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <PageBackground />
      <Crash retry={retry} />
    </View>
  );
}
