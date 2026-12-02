import { ActivityIndicator, View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Button } from "./Button";

function Centered({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md }}>
      {children}
    </View>
  );
}

/**
 * First-load spinner (Design.md §9). On filter / range changes keep the old
 * data on screen instead (React Query `placeholderData: keepPreviousData`).
 */
export function LoadingView({ color }: { color?: string } = {}) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Centered>
      <ActivityIndicator color={color ?? colors.brand} accessibilityLabel={t("mobile.ui.loading", "Loading…")} />
    </Centered>
  );
}

/** Retry state: a plain title, the server's human message, and "Try again" (Design.md §9). */
export function ErrorView({ error, onRetry, title, emoji = "😕" }: { error: unknown; onRetry?: () => void; title?: string; emoji?: string }) {
  const t = useT();
  const { typography } = useTheme();
  return (
    <Centered>
      <AppText style={{ fontSize: 40, lineHeight: 48 }} accessibilityElementsHidden importantForAccessibility="no">
        {emoji}
      </AppText>
      <AppText style={typography.emptyTitle} align="center" accessibilityRole="header">
        {title ?? t("mobile.ui.errorTitle", "That didn't load")}
      </AppText>
      <AppText align="center" tone="muted" accessibilityLiveRegion="polite">
        {errorMessage(error)}
      </AppText>
      {onRetry ? <Button title={t("mobile.ui.tryAgain", "Try again")} variant="secondary" onPress={onRetry} /> : null}
    </Centered>
  );
}

export function EmptyView({ title, message, emoji }: { title: string; message?: string; emoji?: string }) {
  return (
    <Centered>
      {emoji ? (
        <AppText style={{ fontSize: 40, lineHeight: 48 }} accessibilityElementsHidden importantForAccessibility="no">
          {emoji}
        </AppText>
      ) : null}
      <AppText variant="heading" align="center" accessibilityRole="header">
        {title}
      </AppText>
      {message ? (
        <AppText align="center" tone="muted">
          {message}
        </AppText>
      ) : null}
    </Centered>
  );
}

/** A screen whose feature module is documented but not built yet. */
export function ComingSoon({ feature, doc }: { feature: string; doc: string }) {
  const t = useT();
  return <EmptyView emoji="🚧" title={feature} message={t("mobile.ui.comingSoon", "Coming soon. Spec: {doc}", { doc: `docs/features/${doc}` })} />;
}
