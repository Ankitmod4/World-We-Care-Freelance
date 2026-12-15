/**
 * Page skeleton: a header (glass back square, serif title) that scrolls with
 * the content, then the content, then an optional sticky bottom bar. Content is centred with a max width so tablets / desktop web stay
 * readable (responsive).
 */
import { createContext, useContext, useEffect, useState, type ReactElement, type ReactNode } from "react";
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
import { useT } from "@/lib/i18n";
import { router, useCanGoBack, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useArea, useTheme, type AreaName } from "@/theme";
import { AppText } from "./AppText";
import { IconButton } from "./Bits";
import { Button } from "./Button";
import { IconTint } from "./Emoji";
import type { IconName } from "./Icon";
import { PullRefresh } from "./PullRefresh";

/**
 * Room to leave under a page's content for the floating tab bar (0 on pages
 * without it). Set per route in (app)/_layout; custom lists add it to their
 * bottom padding with `useBottomSpace()`.
 */
export const BottomBarSpace = createContext(0);

/** Bottom padding for scrolling content: the tab bar when it shows, else the safe area. */
export function useBottomSpace(): number {
  const bar = useContext(BottomBarSpace);
  const insets = useSafeAreaInsets();
  return Math.max(bar, insets.bottom);
}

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
  /** Sentence case ("Your journal"). Drawn in the serif. */
  title: string;
  subtitle?: string;
  /** Small line above the title ("Tuesday 9 December"). */
  kicker?: string;
  /** Show the back square. Defaults to "if there is somewhere to go back to". */
  back?: boolean;
  onBack?: () => void;
  /** Close (✕) instead of back (‹), for sheets and forms. */
  close?: boolean;
  /** The three-line menu button in the top-left corner (main tabs, where there's no back). */
  menu?: boolean;
  /** One header action: a square glass icon button when it has an icon, else a small gold button. */
  action?: HeaderAction;
  /** Extra element on the right (e.g. IconButtons). */
  right?: ReactNode;
  /** Controls under the title: search, filters. */
  children?: ReactNode;
}

/** Rough width of the longest word, so the title never has to break inside one. */
function longestWord(text: string, fontSize: number, fontScale: number): number {
  return Math.max(...text.split(/\s+/).map((w) => w.length)) * fontSize * 0.55 * fontScale;
}

/** The three-line button that opens the full menu (it slides in from the left). */
export function MenuButton() {
  const t = useT();
  // The menu marks "you are here" from the page it was opened on.
  const from = usePathname();
  return <IconButton icon="menu" label={t("mobile.ui.openMenu", "Open menu")} tone="glass" onPress={() => router.push({ pathname: "/menu", params: { from } })} />;
}

/** Header from the designs: glass square back (or menu) button, serif title, square icon buttons on the right. */
export function PageHeader({ title, subtitle, kicker, back, onBack, close, menu = false, action, right, children }: PageHeaderProps) {
  const { spacing, typography } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const canGoBack = useCanGoBack();
  const showBack = back ?? canGoBack;
  const { width, fontScale } = useWindowDimensions();
  const hasActions = !!(right || action);
  const big = !showBack;
  const titleStyle = big ? { ...typography.page, fontSize: 25, lineHeight: 31 } : typography.page;
  // On narrow screens or with large text the actions drop to their own row instead of squeezing the title.
  const showMenu = menu && !showBack;
  const backWidth = showBack || showMenu ? 36 + spacing.md : 0;
  const titleMin = Math.min(longestWord(title, titleStyle.fontSize, fontScale), width - gutter * 2 - backWidth);

  return (
    <View style={{ paddingTop: insets.top + spacing.lg, paddingBottom: spacing.xs, paddingHorizontal: gutter }}>
      <View style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: spacing.sm, minHeight: 40 }}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: titleMin + backWidth, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            {showBack ? (
              <IconButton
                icon={close ? "close" : "chevron-left"}
                label={close ? t("mobile.ui.close", "Close") : t("mobile.ui.goBack", "Go back")}
                tone="glass"
                onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
              />
            ) : showMenu ? (
              <MenuButton />
            ) : null}
            <View style={{ flex: 1 }}>
              {kicker ? (
                <AppText variant="body" tone="muted" style={{ fontSize: 14, lineHeight: 18 }}>
                  {kicker}
                </AppText>
              ) : null}
              <AppText style={titleStyle} accessibilityRole="header">
                {title}
              </AppText>
              {subtitle ? (
                <AppText variant="caption" tone="muted">
                  {subtitle}
                </AppText>
              ) : null}
            </View>
          </View>
          {hasActions ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, maxWidth: "100%" }}>
              {right}
              {action ? (
                action.icon ? (
                  <IconButton icon={action.icon} label={action.label} tone="glass" onPress={action.onPress} />
                ) : (
                  <Button title={action.label} size="sm" onPress={action.onPress} />
                )
              ) : null}
            </View>
          ) : null}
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
  const bottom = useBottomSpace();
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
        paddingTop: spacing.md,
        // Above the floating tab bar on pages that show it.
        paddingBottom: bottom + spacing.md,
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
  const { spacing } = useTheme();
  const bottom = useBottomSpace();
  const gutter = usePageGutter();
  const a = useArea(header.area);

  return (
    <IconTint.Provider value={a.text}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: (footer ? 0 : bottom) + spacing.xl }}
          refreshControl={
            onRefresh ? <PullRefresh refreshing={!!refreshing} onRefresh={onRefresh} tintColor={a.color} colors={[a.strong]} /> : undefined
          }
        >
          <PageHeader {...header}>{controls}</PageHeader>
          <View style={{ paddingHorizontal: gutter, paddingTop: spacing.lg, gap: spacing.lg }}>{children}</View>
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
  kicker,
  back,
  onBack,
  close,
  menu,
  action,
  right,
  controls,
  intro,
  refreshing,
  onRefresh,
  ...list
}: PageListProps<T>) {
  const { spacing } = useTheme();
  const bottom = useBottomSpace();
  const gutter = usePageGutter();
  const a = useArea(area);

  return (
    <IconTint.Provider value={a.text}>
      <View style={{ flex: 1, backgroundColor: "transparent" }}>
        <FlatList
          keyboardShouldPersistTaps="handled"
          {...list}
          ListHeaderComponent={
            <View style={{ marginHorizontal: -gutter, gap: spacing.lg, paddingBottom: spacing.lg }}>
              <PageHeader area={area} title={title} subtitle={subtitle} kicker={kicker} back={back} onBack={onBack} close={close} menu={menu} action={action} right={right}>
                {controls}
              </PageHeader>
              {intro ? <View style={{ paddingHorizontal: gutter, gap: spacing.lg }}>{intro}</View> : null}
            </View>
          }
          contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottom + spacing.xl, flexGrow: 1 }}
          refreshControl={
            onRefresh ? <PullRefresh refreshing={!!refreshing} onRefresh={onRefresh} tintColor={a.color} colors={[a.strong]} /> : undefined
          }
        />
      </View>
    </IconTint.Provider>
  );
}
