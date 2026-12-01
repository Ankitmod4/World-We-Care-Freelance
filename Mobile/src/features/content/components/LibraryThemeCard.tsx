/** Library theme card and its optimistic Follow button. */
import { memo, useCallback } from "react";
import { Pressable, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import { useTheme, type AreaPalette } from "@/theme";
import { AppText, Button } from "@/ui";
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

export function LibraryFollowButton({ following, pending, onPress, name, palette }: { following: boolean; pending: boolean; onPress: () => void; name: string; palette: Pick<AreaPalette, "strong"> & { text: string } }) {
  const t = useT();
  return (
    <Button
      title={following ? t("mobile.library.following", "Following") : t("mobile.library.follow", "Follow")}
      icon={following ? "check" : "add"}
      size="sm"
      variant={following ? "tonal" : "primary"}
      color={palette.strong}
      textColor={following ? palette.text : undefined}
      onPress={onPress}
      accessibilityLabel={following ? t("mobile.library.followingA11y", "Following {name}. Tap to unfollow", { name }) : t("mobile.library.followA11y", "Follow {name}", { name })}
      accessibilityState={{ selected: following, busy: pending }}
    />
  );
}

export interface LibraryThemeCardProps {
  theme: C.LibraryTheme;
  /** Gradient used for the art when the theme has no cover (cycled for variety). */
  palette: Pick<AreaPalette, "color" | "deep" | "strong"> & { text: string };
  onPress: () => void;
}

export const LibraryThemeCard = memo(function LibraryThemeCard({ theme, palette, onPress }: LibraryThemeCardProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const follow = useThemeFollow(theme);
  const clipsText = t.plural("mobile.library.clipsCount", theme.clipCount, { one: "{count} clip", other: "{count} clips" });
  const followersText = t.plural("mobile.library.followersCount", follow.count, { one: "{count} follower", other: "{count} followers" }, { count: compact(follow.count) });
  const emoji = theme.emoji ?? "🎬";

  return (
    <View style={{ borderRadius: radius.xl - 2, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden" }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${theme.name}. ${theme.tagline ?? ""} ${clipsText}, ${followersText}`}
        accessibilityHint={t("mobile.library.opensTheme", "Opens the theme")}
        style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}
      >
        <Cover uri={theme.coverUrl} emoji={emoji} palette={palette} aspectRatio={16 / 8} rounded={0}>
          {theme.coverUrl ? (
            <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
              <AppText style={{ fontSize: 22, lineHeight: 28 }} accessibilityElementsHidden importantForAccessibility="no">
                {emoji}
              </AppText>
            </View>
          ) : null}
        </Cover>
        <View style={{ padding: spacing.md, paddingBottom: spacing.xs, gap: spacing.xxs }}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {theme.name}
          </AppText>
          {theme.tagline ? (
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {theme.tagline}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md, paddingTop: spacing.xs }}>
        <AppText variant="caption" style={{ flex: 1, color: palette.text, fontWeight: "700" }}>
          {clipsText} · {followersText}
        </AppText>
        <LibraryFollowButton following={follow.on} pending={follow.pending} onPress={() => void follow.toggle()} name={theme.name} palette={palette} />
      </View>
    </View>
  );
});
