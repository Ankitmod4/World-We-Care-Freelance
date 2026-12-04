/** What shows in place of a screen (or the whole app) that hit an unexpected error. */
import { View } from "react-native";
import { router, type ErrorBoundaryProps } from "expo-router";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { IconBadge } from "./IconBadge";

function Crash({ retry, back }: { retry: ErrorBoundaryProps["retry"]; back?: boolean }) {
  const { colors, spacing, typography } = useTheme();
  const t = useT();
  const again = () => {
    // Saved data may be what broke the page, so it loads fresh.
    queryClient.removeQueries({ type: "inactive" });
    void retry();
  };
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md }}>
      <IconBadge emoji="🌱" color={colors.brand} />
      <AppText style={typography.emptyTitle} align="center" accessibilityRole="header">
        {t("mobile.ui.crashTitle", "Something went wrong")}
      </AppText>
      <AppText align="center" tone="muted" accessibilityLiveRegion="polite">
        {t("mobile.ui.crashMessage", "This page ran into a problem. Trying again usually fixes it.")}
      </AppText>
      <Button title={t("mobile.ui.tryAgain", "Try again")} onPress={again} />
      {back ? <Button title={t("mobile.ui.goBack", "Go back")} variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} /> : null}
    </View>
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
      <Crash retry={retry} />
    </View>
  );
}
