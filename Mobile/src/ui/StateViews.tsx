import { useContext, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { IconButton } from "./Bits";
import { Button } from "./Button";
import { Emoji } from "./Emoji";
import { Icon, type IconName } from "./Icon";
import { useHoldPage } from "./PageLoader";
import { SkeletonRow } from "./PageSkeleton";

function Centered({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md }}>
      {children}
    </View>
  );
}

/* ── Status pages (check your email, offline, not found, crash…) ── */

/** Width of the column on tablets / desktop web. */
export const STATUS_MAX_WIDTH = 440;

/**
 * Big icon above a status page's title: a soft violet rounded square with a
 * gold line icon ("Check your email", "You're offline"), or a mint circle
 * with a check ("Email change confirmed").
 */
export function StatusTile({ icon, tone = "violet", emoji, size = 96 }: { icon?: IconName; tone?: "violet" | "success" | "danger"; emoji?: string; size?: number }) {
  const { colors, gold, scheme } = useTheme();
  const dark = scheme === "dark";
  const glyph = Math.round(size * 0.42);
  const inner = emoji ? (
    <Emoji size={glyph} color={gold}>
      {emoji}
    </Emoji>
  ) : icon ? (
    <Icon name={icon} size={glyph} color={tone === "success" ? colors.success : tone === "danger" ? colors.danger : gold} />
  ) : null;

  if (tone !== "violet") {
    const fill = tone === "success" ? (dark ? "#18303a" : "#e0f1ee") : dark ? "#33193a" : "#fde6ec";
    return (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: fill, alignItems: "center", justifyContent: "center" }}>
        {inner}
      </View>
    );
  }
  return (
    <LinearGradient
      colors={dark ? ["#2a2552", "#3b2052"] : ["#ddd5fd", "#ecd3fb"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.31), alignItems: "center", justifyContent: "center" }}
    >
      {inner}
    </LinearGradient>
  );
}

export interface StatusLayoutProps {
  /** Tile / big glyph above the title (StatusTile). */
  art?: ReactNode;
  title: string;
  /** One or two muted lines; may hold bold parts (the email address). */
  message?: ReactNode;
  /** Buttons, full width, stacked. */
  children?: ReactNode;
  /** Small centred lines under the buttons. */
  footer?: ReactNode;
  /** Glass back square in the top-left corner. */
  onBack?: () => void;
  backLabel?: string;
}

/**
 * Centred status page from the designs: icon tile, serif title, muted lines,
 * gold main button + glass second button. Sits a little above the middle of
 * the screen; scrolls when the text is large. Transparent: the page
 * background shows through.
 */
export function StatusLayout({ art, title, message, children, footer, onBack, backLabel }: StatusLayoutProps) {
  const { spacing } = useTheme();
  const t = useT();
  // Read the context directly: the app-crash screen sits above the safe-area provider.
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0, left: 0, right: 0 };
  const { width, height } = useWindowDimensions();
  const gutter = Math.max(18, (width - STATUS_MAX_WIDTH) / 2);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + spacing.lg,
          paddingBottom: insets.bottom + spacing.xl,
          paddingHorizontal: gutter,
        }}
      >
        {onBack ? (
          <View style={{ flexDirection: "row" }}>
            <IconButton icon="chevron-left" tone="glass" label={backLabel ?? t("mobile.ui.goBack", "Go back")} onPress={onBack} />
          </View>
        ) : null}
        {/* Centred a little above the middle, like the designs. */}
        <View style={{ flexGrow: 1, justifyContent: "center", paddingBottom: Math.round(height * 0.22), paddingTop: spacing.xl }}>
          <View style={{ alignItems: "center" }}>
            {art ? <View style={{ marginBottom: spacing.xl - 4 }}>{art}</View> : null}
            <AppText display align="center" accessibilityRole="header" style={{ fontSize: 23.5, lineHeight: 28 }}>
              {title}
            </AppText>
            {message ? (
              <AppText tone="muted" align="center" accessibilityLiveRegion="polite" style={{ marginTop: spacing.sm + 2, fontSize: 14, lineHeight: 18.5, letterSpacing: -0.1, maxWidth: 310 }}>
                {message}
              </AppText>
            ) : null}
          </View>
          {children ? <View style={{ gap: spacing.md - 2, marginTop: spacing.xl }}>{children}</View> : null}
          {footer ? <View style={{ marginTop: spacing.md + 2, alignItems: "center", gap: spacing.xs }}>{footer}</View> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * First load of a list or section: the shape of what's coming. On filter / range
 * changes keep the old data on screen instead (`placeholderData: keepPreviousData`).
 */
export function LoadingView() {
  const { spacing } = useTheme();
  const t = useT();
  useHoldPage();
  return (
    <View style={{ gap: spacing.md }} accessible accessibilityRole="progressbar" accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
      <SkeletonRow />
      <SkeletonRow />
      <SkeletonRow />
    </View>
  );
}

/** Under a list while its next items load. */
export function LoadingMore() {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ paddingVertical: spacing.md }} accessible accessibilityRole="progressbar" accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
      <SkeletonRow />
    </View>
  );
}

/** Retry state: a plain title, the server's human message, and "Try again" (Design.md §9). */
export function ErrorView({ error, onRetry, title, emoji = "😕" }: { error: unknown; onRetry?: () => void; title?: string; emoji?: string }) {
  const t = useT();
  const { typography, spacing } = useTheme();
  return (
    <Centered>
      <StatusTile emoji={emoji} size={72} />
      <AppText style={[typography.emptyTitle, { marginTop: spacing.xs }]} align="center" accessibilityRole="header">
        {title ?? t("mobile.ui.errorTitle", "That didn't load")}
      </AppText>
      <AppText align="center" tone="muted" accessibilityLiveRegion="polite" style={{ fontSize: 14.5, lineHeight: 20 }}>
        {errorMessage(error)}
      </AppText>
      {onRetry ? <Button title={t("mobile.ui.tryAgain", "Try again")} variant="secondary" onPress={onRetry} style={{ alignSelf: "stretch", maxWidth: STATUS_MAX_WIDTH, marginTop: spacing.xs }} /> : null}
    </Centered>
  );
}

export function EmptyView({ title, message, emoji }: { title: string; message?: string; emoji?: string }) {
  const { typography, spacing } = useTheme();
  return (
    <Centered>
      {emoji ? <StatusTile emoji={emoji} size={72} /> : null}
      <AppText style={[typography.emptyTitle, { marginTop: spacing.xs }]} align="center" accessibilityRole="header">
        {title}
      </AppText>
      {message ? (
        <AppText align="center" tone="muted" style={{ fontSize: 14.5, lineHeight: 20 }}>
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
