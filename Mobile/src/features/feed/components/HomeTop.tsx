/**
 * The top of Home: a top bar (menu, today's date, search, the bell), the
 * greeting under it as the page's heading, the check-in card, and the two
 * photo tiles (Gratitude wall, Having a hard day?).
 */
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { useUnreadCount } from "@/features/notifications";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { ART, AppText, Avatar, AVATAR_GRADIENTS, Icon, IconButton, MenuButton, useCardLook, usePageGutter, useTileMinWidth, type IconName } from "@/ui";
import type { Feed } from "@/types/api-types";
import { CHECK_IN_FEELINGS } from "../feelings";
import { useGratitude } from "../hooks/use-feed";

/* ── header ── */

function greetingKey(hour: number): "morning" | "afternoon" | "evening" {
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

export function HomeHeader() {
  const t = useT();
  const { spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const user = useSession((s) => s.user);
  const unread = useUnreadCount();
  const now = new Date();
  const first = (user?.displayName ?? "").trim().split(/\s+/)[0] ?? "";
  const kicker = t("mobile.feed.todayKicker", "{weekday} {day} {month}", {
    weekday: t.date(now, { weekday: "long" }),
    day: t.date(now, { day: "numeric" }),
    month: t.date(now, { month: "long" }),
  });
  const part = greetingKey(now.getHours());
  const title = first
    ? part === "morning"
      ? t("mobile.feed.goodMorningName", "Good morning, {name}", { name: first })
      : part === "afternoon"
        ? t("mobile.feed.goodAfternoonName", "Good afternoon, {name}", { name: first })
        : t("mobile.feed.goodEveningName", "Good evening, {name}", { name: first })
    : part === "morning"
      ? t("mobile.feed.goodMorning", "Good morning")
      : part === "afternoon"
        ? t("mobile.feed.goodAfternoon", "Good afternoon")
        : t("mobile.feed.goodEvening", "Good evening");

  return (
    <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: gutter, gap: spacing.md }}>
      {/* Top bar: menu, today's date, search and alerts. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
        <MenuButton />
        <AppText numberOfLines={1} tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 19, fontWeight: "500" }}>
          {kicker}
        </AppText>
        <IconButton icon="search" label={t("mobile.feed.searchA11y", "Search")} tone="glass" onPress={() => router.push("/search")} />
        <IconButton icon="notifications-none" label={t("mobile.feed.notificationsA11y", "Notifications")} tone="glass" badge={unread || undefined} onPress={() => router.push("/notifications")} />
      </View>
      {/* The greeting belongs to the page, under the bar. */}
      <AppText accessibilityRole="header" style={{ ...typography.page, fontSize: 27, lineHeight: 33 }}>
        {title}
      </AppText>
    </View>
  );
}

/* ── check-in card ── */

const DISC = 44;
const DISC_GAP = 12;

/** Recent people from the feed (named, not you), newest first. */
function recentPeople(posts: readonly Feed.FeedPost[], meId: string | undefined) {
  const seen = new Set<string>();
  const out: { id: string; name: string; avatar: string | null }[] = [];
  for (const p of posts) {
    if (p.isAnonymous || !p.authorId || p.authorId === meId || p.isOwn || seen.has(p.authorId)) continue;
    seen.add(p.authorId);
    out.push({ id: p.authorId, name: p.authorName, avatar: p.authorAvatar });
    if (out.length >= 8) break;
  }
  return out;
}

export function CheckInCard({ posts }: { posts: readonly Feed.FeedPost[] }) {
  const { colors, spacing, radius, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const me = useSession((s) => s.user);
  const dark = scheme === "dark";
  const people = useMemo(() => recentPeople(posts, me?.id), [posts, me?.id]);
  const [rowWidth, setRowWidth] = useState(0);
  const fits = rowWidth ? Math.max(0, Math.floor((rowWidth + DISC_GAP) / (DISC + DISC_GAP)) - 1) : 4;
  const shown = people.slice(0, fits);
  const [pinkFrom, pinkTo] = AVATAR_GRADIENTS[4]!;
  const muted = dark ? "#b9b5d6" : colors.textMuted;

  const compose = (feeling?: string) => router.push(feeling ? { pathname: "/post/new", params: { feeling } } : "/post/new");

  return (
    <View style={{ ...card, padding: spacing.lg, gap: spacing.md }}>
      <View style={{ flexDirection: "row", gap: DISC_GAP }} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
        <Pressable
          onPress={() => compose()}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.feed.checkInA11y", "Check in: share how you're doing")}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}
        >
          <View
            style={{
              width: DISC,
              height: DISC,
              borderRadius: DISC / 2,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pinkFrom,
              backgroundImage: `linear-gradient(135deg, ${pinkFrom}, ${pinkTo})`,
              borderWidth: 2,
              borderColor: `${pinkTo}cc`,
            }}
          >
            <Icon name="add" size={18} color="#ffffff" />
          </View>
        </Pressable>
        {shown.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => router.push(`/u/${p.id}`)}
            accessibilityRole="link"
            accessibilityLabel={t("mobile.feed.authorOpenProfileA11y", "{name}. Open profile", { name: p.name })}
            style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}
          >
            <Avatar uri={p.avatar} name={p.name} size={DISC} />
          </Pressable>
        ))}
      </View>

      {/* "Check in · proud · tired · hopeful · grateful": each word starts a post; a line never starts with a dot. */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
        {[{ key: "", label: t("mobile.feed.checkIn", "Check in"), a11y: t("mobile.feed.checkInA11y", "Check in: share how you're doing") }, ...CHECK_IN_FEELINGS.map((f) => ({ key: f.key, label: t.msg(f.label), a11y: t("mobile.feed.checkInFeelingA11y", "Check in feeling {feeling}", { feeling: t.msg(f.label) }) }))].map((w, i, all) => (
          <View key={w.key || "check-in"} style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable onPress={() => compose(w.key || undefined)} accessibilityRole="button" accessibilityLabel={w.a11y} hitSlop={6}>
              <AppText style={{ fontSize: 14, lineHeight: 20, color: muted }}>{w.label}</AppText>
            </Pressable>
            {i < all.length - 1 ? <AppText style={{ fontSize: 14, lineHeight: 20, color: muted }}>{" · "}</AppText> : null}
          </View>
        ))}
      </View>

      <Pressable
        onPress={() => compose()}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.feed.howAreYouA11y", "How are you doing today? Write a post")}
        style={({ pressed }) => ({
          minHeight: 44,
          justifyContent: "center",
          paddingHorizontal: spacing.lg - 1,
          paddingVertical: spacing.sm,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
          backgroundColor: pressed ? (dark ? "rgba(255,255,255,0.08)" : colors.surfaceHover) : dark ? "rgba(255,255,255,0.04)" : colors.surface,
        })}
      >
        <AppText style={{ fontSize: 15, lineHeight: 20, color: muted }}>{t("mobile.feed.howAreYou", "How are you doing today?")}</AppText>
      </Pressable>
    </View>
  );
}

/* ── photo tiles ── */

function PhotoTile({ image, icon, iconColor, title, subtitle, onPress, label }: { image: number; icon: IconName; iconColor: string; title: string; subtitle: string; onPress: () => void; label: string }) {
  const { colors, spacing, scheme, motion } = useTheme();
  const dark = scheme === "dark";
  const min = useTileMinWidth(136);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: min,
        minHeight: 113,
        borderRadius: 20,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <Image source={image} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" accessibilityIgnoresInvertColors />
      <LinearGradient
        colors={dark ? ["rgba(11,10,30,0.12)", "rgba(11,10,30,0.62)"] : ["rgba(246,243,252,0.55)", "rgba(246,243,252,0.78)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <View style={{ padding: spacing.lg - 1, paddingTop: spacing.lg, gap: spacing.md + 2 }}>
        <Icon name={icon} size={22} color={iconColor} />
        <View style={{ gap: 2 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: dark ? "#ffffff" : colors.text }}>{title}</AppText>
          <AppText style={{ fontSize: 14, lineHeight: 19, color: dark ? "rgba(255,255,255,0.72)" : colors.textMuted }}>{subtitle}</AppText>
        </View>
      </View>
    </Pressable>
  );
}

/** Thank-yous posted today, from the wall's first page ("20+" when the whole page is today's). */
function useGratitudeToday(): { count: number; more: boolean } | null {
  const wall = useGratitude("");
  const first = wall.data?.pages[0];
  if (!first) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = first.items.filter((g) => new Date(g.createdAt).getTime() >= start.getTime()).length;
  return { count: today, more: today > 0 && today === first.items.length && !!first.nextCursor };
}

export function HomeTiles() {
  const { spacing, gold, colors } = useTheme();
  const t = useT();
  const today = useGratitudeToday();
  const gratitudeLine = today && today.count > 0
    ? today.more
      ? t("mobile.feed.gratitudeTodayMore", "{count}+ new today", { count: t.number(today.count) })
      : t.plural("mobile.feed.gratitudeToday", today.count, { one: "{count} new today", other: "{count} new today" })
    : t("mobile.feed.gratitudeSayThanks", "Say thank you");

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
      <PhotoTile
        image={ART.gratitudeJar}
        icon="light"
        iconColor={gold}
        title={t("mobile.feed.gratitudeTileTitle", "Gratitude wall")}
        subtitle={gratitudeLine}
        onPress={() => router.push("/gratitude")}
        label={t("mobile.feed.gratitudeTileA11y2", "Gratitude wall. {line}", { line: gratitudeLine })}
      />
      <PhotoTile
        image={ART.lighthouseTile}
        icon="favorite-border"
        iconColor={colors.brand}
        title={t("mobile.feed.hardDayTitle", "Having a hard day?")}
        subtitle={t("mobile.feed.hardDayHint", "Free, private help")}
        onPress={() => router.push("/help")}
        label={t("mobile.feed.hardDayA11y", "Having a hard day? Free, private help")}
      />
    </View>
  );
}
