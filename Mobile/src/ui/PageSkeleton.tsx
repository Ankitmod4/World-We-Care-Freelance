/** The shape of a page, drawn while the real one loads. */
import type { ReactNode } from "react";
import { View } from "react-native";
import { router, useCanGoBack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { IconButton } from "./Bits";
import { Skeleton, SkeletonCard } from "./Motion";
import { usePageGutter } from "./Page";

export type PageLayout = "feed" | "cards" | "rows" | "detail" | "form" | "chat" | "profile" | "tiles" | "menu";

const LAYOUTS: Readonly<Record<string, PageLayout>> = {
  index: "feed",
  discover: "tiles",
  messages: "rows",
  notifications: "rows",
  profile: "profile",
  "chatrooms/[slug]/index": "chat",
  "chatrooms/[slug]/members": "rows",
  donate: "form",
  "journal/entry": "form",
  members: "rows",
  menu: "menu",
  "messages/[userId]": "chat",
  "messages/new": "rows",
  "money/methods": "rows",
  "money/withdraw": "form",
  "post/[id]": "feed",
  "profile-edit": "form",
  "settings/index": "rows",
  "settings/blocked": "rows",
  "settings/language": "rows",
  "u/[id]/index": "profile",
  "u/[id]/connections": "rows",
  "admin/index": "tiles",
};

/** The layout a route's skeleton uses; staff screens start with "admin/". */
export function pageLayout(route: string): PageLayout {
  const known = LAYOUTS[route];
  if (known) return known;
  if (route.endsWith("/new") || route.startsWith("settings/")) return "form";
  return /\]$/.test(route) ? "detail" : "cards";
}

function Card({ children, row = false }: { children: ReactNode; row?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.card,
        padding: spacing.md,
        gap: spacing.md,
        flexDirection: row ? "row" : "column",
        alignItems: row ? "center" : undefined,
      }}
    >
      {children}
    </View>
  );
}

/** A person, message or setting: round picture and two lines. */
export function SkeletonRow() {
  const { spacing } = useTheme();
  return (
    <Card row>
      <Skeleton width={42} height={42} rounded={21} />
      <View style={{ flex: 1, gap: spacing.sm }}>
        <Skeleton width="55%" height={14} />
        <Skeleton width="80%" />
      </View>
    </Card>
  );
}

/** A feed post. */
export function SkeletonPost({ photo = false }: { photo?: boolean }) {
  const { spacing, radius } = useTheme();
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Skeleton width={42} height={42} rounded={21} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Skeleton width="45%" height={14} />
          <Skeleton width="25%" />
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Skeleton width="95%" />
        <Skeleton width="60%" />
      </View>
      {photo ? <Skeleton height={180} rounded={radius.lg} /> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Skeleton width={92} height={40} rounded={radius.pill} />
        <Skeleton width={64} height={40} rounded={radius.pill} />
      </View>
    </Card>
  );
}

const times = (n: number, draw: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => draw(i));

function Body({ layout }: { layout: PageLayout }) {
  const { spacing, radius } = useTheme();
  switch (layout) {
    case "feed":
      return (
        <>
          <SkeletonRow />
          <SkeletonPost />
          <SkeletonPost photo />
        </>
      );
    case "rows":
      return times(8, (i) => <SkeletonRow key={i} />);
    case "tiles":
      return times(5, (i) => (
        <View key={i} style={{ flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <SkeletonCard artHeight={48} />
          </View>
          <View style={{ flex: 1 }}>
            <SkeletonCard artHeight={48} />
          </View>
        </View>
      ));
    case "menu":
      return (
        <>
          <Skeleton height={48} rounded={radius.md} />
          <Skeleton height={42} rounded={radius.md} />
          {times(5, (i) => (
            <View key={i} style={{ flexDirection: "row", gap: spacing.md }}>
              {times(3, (k) => (
                <Skeleton key={k} height={100} rounded={radius.card} style={{ flex: 1 }} />
              ))}
            </View>
          ))}
        </>
      );
    case "detail":
      return (
        <>
          <Skeleton height={200} rounded={radius.card} />
          <Skeleton width="80%" height={22} />
          <Skeleton width="45%" />
          <Card>{times(5, (i) => <Skeleton key={i} width={i === 4 ? "60%" : "96%"} />)}</Card>
          <SkeletonRow />
        </>
      );
    case "form":
      return (
        <>
          {times(4, (i) => (
            <View key={i} style={{ gap: spacing.sm }}>
              <Skeleton width="35%" />
              <Skeleton height={i === 2 ? 110 : 50} rounded={radius.md} />
            </View>
          ))}
          <Skeleton height={50} rounded={radius.pill} />
        </>
      );
    case "chat":
      return times(6, (i) => <Skeleton key={i} width={i % 3 ? "62%" : "74%"} height={i % 2 ? 44 : 64} rounded={radius.lg} style={{ alignSelf: i % 2 ? "flex-end" : "flex-start" }} />);
    case "profile":
      return (
        <>
          <View style={{ alignItems: "center", gap: spacing.md }}>
            <Skeleton width={92} height={92} rounded={46} />
            <Skeleton width="45%" height={20} />
            <Skeleton width="65%" />
          </View>
          <Skeleton height={72} rounded={radius.card} />
          <SkeletonPost />
          <SkeletonPost />
        </>
      );
    case "cards":
      return (
        <>
          <Skeleton height={46} rounded={radius.pill} />
          {times(4, (i) => <SkeletonCard key={i} artHeight={110} />)}
        </>
      );
  }
}

/** A whole page: header and content. The back button is real, so you can leave while it loads. */
export function PageSkeleton({ layout, back = true }: { layout: PageLayout; back?: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const canGoBack = useCanGoBack();
  return (
    <View style={{ flex: 1, overflow: "hidden", paddingTop: insets.top + spacing.md, paddingHorizontal: gutter, gap: spacing.xl }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
        {back && canGoBack ? <IconButton icon="arrow-back" label={t("mobile.ui.goBack", "Go back")} tone="glass" onPress={() => router.back()} /> : null}
        <View style={{ flex: 1, gap: spacing.sm }}>
          <Skeleton width="50%" height={22} />
          <Skeleton width="72%" />
        </View>
      </View>
      <View style={{ gap: spacing.md }} accessible accessibilityRole="progressbar" accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
        <Body layout={layout} />
      </View>
    </View>
  );
}
