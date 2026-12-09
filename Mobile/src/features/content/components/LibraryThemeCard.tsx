/**
 * Library theme pieces from the designs: the "Themes you follow" tile
 * (violet icon tile, name, clip count), the photo hero on a theme page and
 * the optimistic Follow / Following button.
 */
import { memo, useCallback } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useQueryClient } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import { useTheme, type AreaPalette } from "@/theme";
import { AppText, Button, Emoji, Icon, useCardLook } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { libraryApi } from "../api";
import { compact } from "../format";
import { contentKeys, useOptimisticToggle } from "../hooks";
import { Cover } from "./Cover";

/** Follow / Following with rollback; keeps the themes list, theme page and Following feed in sync. */
export function useThemeFollow(theme: Pick<C.LibraryTheme, "id" | "slug" | "following" | "followerCount">) {
  const qc = useQueryClient();
  const send = useCallback(async () => {
    const r = await libraryApi.follow(theme.id);
    const patch = (t: C.LibraryTheme) => (t.id === theme.id ? { ...t, following: r.following, followerCount: r.followerCount } : t);
    qc.setQueryData<C.LibraryTheme[]>(contentKeys.library.themes, (list) => list?.map(patch));
    qc.setQueryData<C.LibraryThemeDetail>(contentKeys.library.theme(theme.slug), (t) => (t ? { ...t, following: r.following, followerCount: r.followerCount } : t));
    return { on: r.following, count: r.followerCount };
  }, [qc, theme.id, theme.slug]);
  const onSettled = useCallback(() => void qc.invalidateQueries({ queryKey: contentKeys.library.following }), [qc]);
  return useOptimisticToggle({ on: theme.following, count: theme.followerCount }, send, onSettled);
}

/** Following = gold-outline pill; Follow = Aurora pill. */
export function LibraryFollowButton({ following, pending, onPress, name, palette }: { following: boolean; pending: boolean; onPress: () => void; name: string; palette?: Pick<AreaPalette, "strong"> & { text: string } }) {
  const t = useT();
  void palette;
  return (
    <Button
      title={following ? t("mobile.library.following", "Following") : t("mobile.library.follow", "Follow")}
      size="sm"
      variant={following ? "tonal" : "aurora"}
      onPress={onPress}
      accessibilityLabel={following ? t("mobile.library.followingA11y", "Following {name}. Tap to unfollow", { name }) : t("mobile.library.followA11y", "Follow {name}", { name })}
      accessibilityState={{ selected: following, busy: pending }}
    />
  );
}

/** Violet rounded tile with the theme's icon drawn in gold. */
export function ThemeIconTile({ emoji, size = 46 }: { emoji: string; size?: number }) {
  const { scheme, gold } = useTheme();
  const dark = scheme === "dark";
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: dark ? "#2f2a55" : "#ece6fd",
        backgroundImage: dark ? "linear-gradient(135deg, #3a3168, #2a2550)" : undefined,
      }}
    >
      <Emoji size={Math.round(size * 0.44)} color={gold}>
        {emoji}
      </Emoji>
    </View>
  );
}

/** "Themes you follow" tile: icon tile, name, "24 clips". A small gold check marks followed themes when all are shown. */
export const LibraryThemeTile = memo(function LibraryThemeTile({ theme, width, onPress, markFollowed }: { theme: C.LibraryTheme; width: number; onPress: () => void; markFollowed?: boolean }) {
  const { spacing, motion, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  const clips = t.plural("mobile.library.clipsCount", theme.clipCount, { one: "{count} clip", other: "{count} clips" });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[theme.name, clips, theme.following ? t("mobile.library.following", "Following") : null].filter(Boolean).join(". ")}
      accessibilityHint={t("mobile.library.opensTheme", "Opens the theme")}
      style={({ pressed }) => ({
        ...card,
        width,
        alignItems: "center",
        gap: 2,
        paddingTop: spacing.md - 2,
        paddingBottom: spacing.md,
        paddingHorizontal: spacing.xs,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <ThemeIconTile emoji={theme.emoji ?? "🎬"} />
      <AppText align="center" style={{ fontSize: 16.5, lineHeight: 21, fontWeight: "700", marginTop: spacing.sm }}>
        {theme.name}
      </AppText>
      <AppText variant="caption" tone="muted" align="center">
        {clips}
      </AppText>
      {markFollowed && theme.following ? (
        <View style={{ position: "absolute", top: spacing.sm, right: spacing.sm, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent }}>
          <Icon name="check" size={13} color={colors.onAccent} />
        </View>
      ) : null}
    </Pressable>
  );
});

/** Theme page hero: photo (or a steady scene) under a dark wash, serif name, line, counts and Follow. */
export function LibraryThemeHero({ theme, clipTotal }: { theme: C.LibraryTheme; clipTotal: number }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const follow = useThemeFollow(theme);
  const clips = clipTotal || theme.clipCount;
  const counts = [
    t.plural("mobile.library.clipsCount", clips, { one: "{count} clip", other: "{count} clips" }, { count: compact(clips) }),
    t.plural("mobile.library.followingCount", follow.count, { one: "{count} following", other: "{count} following" }, { count: compact(follow.count) }),
  ].join(" · ");
  return (
    <Cover uri={theme.coverUrl} fallback={theme.id} emoji={theme.emoji ?? "🎬"} palette={{ color: colors.brand, deep: colors.brand }} aspectRatio={null} rounded={radius.card + 4}>
      <LinearGradient colors={["rgba(14,12,32,0.72)", "rgba(14,12,32,0.5)", "rgba(14,12,32,0.78)"]} locations={[0, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none" />
      <View style={{ padding: spacing.lg + 2, gap: spacing.sm }}>
        <AppText display style={{ fontSize: 30, lineHeight: 34, color: colors.onHero }} accessibilityRole="header">
          {theme.name}
        </AppText>
        {theme.tagline ? <AppText style={{ fontSize: 15, lineHeight: 21, color: colors.onHeroMuted }}>{theme.tagline}</AppText> : null}
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.sm, marginTop: spacing.sm }}>
          <AppText style={{ fontSize: 14, lineHeight: 19, color: colors.onHero, flexShrink: 1 }}>{counts}</AppText>
          <LibraryFollowButton following={follow.on} pending={follow.pending} onPress={() => void follow.toggle()} name={theme.name} />
        </View>
      </View>
    </Cover>
  );
}
