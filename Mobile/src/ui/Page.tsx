/**
 * Page skeleton (Design.md §4): a header with a colour wash that fades into the
 * page and scrolls with the content, then the content, then an optional sticky
 * bottom bar. Content is centred with a max width so tablets / desktop web stay
 * readable (responsive).
 */
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type FlatListProps,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { router, useCanGoBack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { alpha, hitSlopFor, useArea, usePageColor, useTheme, type AreaName } from "@/theme";
import { AppText } from "./AppText";
import { IconButton } from "./Bits";
import { IconTint } from "./Emoji";
import { Icon, type IconName } from "./Icon";
import { PullRefresh } from "./PullRefresh";

/** Max width of page content on wide screens. */
export const CONTENT_MAX_WIDTH = 720;

/** Horizontal padding that centres content at CONTENT_MAX_WIDTH (never below the 16px gutter). */
export function usePageGutter(): number {
  const { width } = useWindowDimensions();
  const { spacing } = useTheme();
  return Math.max(spacing.lg, (width - CONTENT_MAX_WIDTH) / 2);
}

/**
 * Smallest width a grid tile may shrink to before the row wraps: `px` at normal
 * text size, more with large text, never wider than the page.
 */
export function useTileMinWidth(px: number): number {
  const { width, fontScale } = useWindowDimensions();
  return Math.min(px * fontScale, width - usePageGutter() * 2 - 48);
}

export interface HeaderAction {
  label: string;
  icon?: IconName;
  onPress: () => void;
}

export interface PageHeaderProps {
  area: AreaName;
  /** Sentence case ("Your journal"). */
  title: string;
  subtitle?: string;
  /** Show the back circle. Defaults to "if there is somewhere to go back to". */
  back?: boolean;
  onBack?: () => void;
  /** One gradient pill on the right ("+ Write"). */
  action?: HeaderAction;
  /** Extra element on the right (e.g. an IconButton). */
  right?: ReactNode;
  /** Controls inside the wash, under the title: search, filters. */
  children?: ReactNode;
}

/** Rough width of the longest word, so the title never has to break inside one. */
function longestWord(text: string, fontSize: number, fontScale: number): number {
  return Math.max(...text.split(/\s+/).map((w) => w.length)) * fontSize * 0.62 * fontScale;
}

export function PageHeader({ area, title, subtitle, back, onBack, action, right, children }: PageHeaderProps) {
  const { colors, spacing, radius, typography, motion, tint, scheme } = useTheme();
  const t = useT();
  const a = useArea(area);
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const colored = usePageColor();
  const canGoBack = useCanGoBack();
  const showBack = back ?? canGoBack;
  const { width, fontScale } = useWindowDimensions();
  const hasActions = !!(right || action);
  // On narrow screens or with large text the actions drop to their own row instead of squeezing the title.
  const backWidth = showBack ? 36 + spacing.md : 0;
  const titleMin = Math.min(longestWord(title, typography.page.fontSize, fontScale), width - gutter * 2 - backWidth);
  const subtitleText = subtitle ? (
    <AppText variant="caption" tone="muted">
      {subtitle}
    </AppText>
  ) : null;

  return (
    <View style={{ paddingTop: insets.top + spacing.md, paddingBottom: spacing.lg, paddingHorizontal: gutter }}>
      {/* On a coloured page the colours already fill the whole background. */}
      {colored ? null : (
        <LinearGradient
          colors={[alpha(a.color, tint.border), alpha(a.second, tint.pill), alpha(colors.ground, "00")]}
          locations={[0, 0.6, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />
      )}
      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: spacing.sm, minHeight: hasActions ? 36 : 44 }}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: titleMin + backWidth, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              {showBack ? (
                <IconButton
                  icon="arrow-back"
                  label={t("mobile.ui.goBack", "Go back")}
                  tone="glass"
                  onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
                />
              ) : null}
              <View style={{ flex: 1 }}>
                <AppText style={typography.page} accessibilityRole="header">
                  {title}
                </AppText>
                {hasActions ? null : subtitleText}
              </View>
            </View>
            {hasActions ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, maxWidth: "100%" }}>
                {right}
                {action ? (
                  <Pressable
                    onPress={action.onPress}
                    accessibilityRole="button"
                    accessibilityLabel={action.label}
                    hitSlop={hitSlopFor(36)}
                    style={({ pressed }) => ({
                      borderRadius: radius.pill,
                      overflow: "hidden",
                      transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
                      // Dark: a soft glow in the page's colour and a glossy top edge.
                      ...(scheme === "dark" ? { boxShadow: `0 8px 22px -8px ${a.color}b3, inset 0 1px 0 rgba(255,255,255,0.28)` } : null),
                    })}
                  >
                    <LinearGradient
                      colors={[a.strong, a.deep]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: 14, paddingVertical: 9 }}
                    >
                      {action.icon ? <Icon name={action.icon} size={16} color={colors.onHero} /> : null}
                      <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: colors.onHero }}>{action.label}</AppText>
                    </LinearGradient>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
          {hasActions ? subtitleText : null}
        </View>
        {children}
      </View>
    </View>
  );
}

/* ── Sticky bottom bar (forms): status line + one main button; hides with the keyboard ── */
export interface StickyBarProps {
  /** "What's missing" / "Ready ✨" / error line. */
  status?: string;
  statusTone?: "muted" | "success" | "danger";
  children: ReactNode;
}

export function StickyBar({ status, statusTone = "muted", children }: StickyBarProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (keyboardOpen) return null;

  const statusColor = { muted: colors.textMuted, success: colors.success, danger: colors.danger }[statusTone];
  return (
    <View
      style={{
        backgroundColor: colors.ground,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: spacing.md,
        paddingBottom: insets.bottom + spacing.md,
        paddingHorizontal: gutter,
        gap: spacing.sm,
      }}
    >
      {status ? (
        <AppText variant="caption" align="center" style={{ color: statusColor, fontWeight: "600" }} accessibilityLiveRegion="polite">
          {status}
        </AppText>
      ) : null}
      {children}
    </View>
  );
}

/* ── Scrolling page ── */
export interface PageProps extends PageHeaderProps {
  /** Header controls (search, filters). */
  controls?: ReactNode;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Sticky bottom bar (StickyBar). */
  footer?: ReactNode;
}

export function Page({ controls, children, refreshing, onRefresh, footer, ...header }: PageProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const a = useArea(header.area);
  const colored = usePageColor();

  return (
    <IconTint.Provider value={a.text}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colored ? "transparent" : colors.ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: (footer ? 0 : insets.bottom) + spacing.xxl }}
          refreshControl={
            onRefresh ? <PullRefresh refreshing={!!refreshing} onRefresh={onRefresh} tintColor={a.color} colors={[a.strong]} /> : undefined
          }
        >
          <PageHeader {...header}>{controls}</PageHeader>
          <View style={{ paddingHorizontal: gutter, paddingTop: spacing.lg, gap: spacing.xl }}>{children}</View>
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
    </IconTint.Provider>
  );
}

/* ── List page: FlatList with the wash header on top ── */
export type PageListProps<T> = PageHeaderProps &
  Omit<FlatListProps<T>, "ListHeaderComponent" | "contentContainerStyle" | "refreshControl"> & {
    controls?: ReactNode;
    /** Content between the header and the list (cards, segmented control…). */
    intro?: ReactElement | null;
    refreshing?: boolean;
    onRefresh?: () => void;
  };

export function PageList<T>({
  area,
  title,
  subtitle,
  back,
  onBack,
  action,
  right,
  controls,
  intro,
  refreshing,
  onRefresh,
  ...list
}: PageListProps<T>) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const a = useArea(area);
  const colored = usePageColor();

  return (
    <IconTint.Provider value={a.text}>
      <View style={{ flex: 1, backgroundColor: colored ? "transparent" : colors.ground }}>
        <FlatList
          keyboardShouldPersistTaps="handled"
          {...list}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -gutter, gap: spacing.lg, paddingBottom: spacing.lg }}>
              <PageHeader area={area} title={title} subtitle={subtitle} back={back} onBack={onBack} action={action} right={right}>
                {controls}
              </PageHeader>
              {intro ? <View style={{ paddingHorizontal: gutter, gap: spacing.lg }}>{intro}</View> : null}
            </View>
          }
          contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: insets.bottom + spacing.xxl, flexGrow: 1 }}
          refreshControl={
            onRefresh ? <PullRefresh refreshing={!!refreshing} onRefresh={onRefresh} tintColor={a.color} colors={[a.strong]} /> : undefined
          }
        />
      </View>
    </IconTint.Provider>
  );
}
