/** Poster tile for clip grids and "Next up" strips: poster, duration badge, title, ♥ count. */
import { memo, useCallback } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { alpha, areas, useArea, useTheme } from "@/theme";
import { AppText, Icon, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { libraryApi } from "../api";
import { compact, duration } from "../format";
import { contentKeys, useOptimisticReaction, useOptimisticToggle } from "../hooks";
import { Cover } from "./Cover";
import { ReactionButton } from "./Reactions";

/** Width of one tile in a 2-column grid inside the page gutter. */
export function useClipGridWidth(gap: number): number {
  const { width } = useWindowDimensions();
  const gutter = usePageGutter();
  return Math.floor((width - gutter * 2 - gap) / 2);
}

/** React (tap = like, long-press = picker) and save straight from a grid tile. */
function ClipTileActions({ clip }: { clip: C.LibraryClip }) {
  const { colors } = useTheme();
  const t = useT();
  const a = useArea("library");
  const qc = useQueryClient();
  const refreshPlayer = useCallback(() => void qc.invalidateQueries({ queryKey: [...contentKeys.library.all, "clip", clip.id] }), [qc, clip.id]);
  const sendReaction = useCallback(
    async (type: C.ContentReactionType) => {
      const r = await libraryApi.like(clip.id, type);
      return { reaction: r.myReaction, count: r.likeCount };
    },
    [clip.id],
  );
  const reaction = useOptimisticReaction({ reaction: clip.myReaction, count: clip.likeCount }, sendReaction, refreshPlayer);
  const sendSave = useCallback(async () => {
    const r = await libraryApi.save(clip.id);
    return { on: r.saved, count: r.saveCount };
  }, [clip.id]);
  const savedSettled = useCallback(() => {
    void qc.invalidateQueries({ queryKey: queryKeys.saved.clips });
    refreshPlayer();
  }, [qc, refreshPlayer]);
  const save = useOptimisticToggle({ on: clip.saved, count: clip.saveCount }, sendSave, savedSettled);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(type) => void reaction.react(type)} color={a.text} compact />
      <Pressable
        onPress={() => void save.toggle()}
        accessibilityRole="button"
        accessibilityState={{ selected: save.on, busy: save.pending }}
        accessibilityLabel={save.on ? t("mobile.library.unsaveClipA11y", "Saved. Tap to remove {title} from Saved", { title: clip.title }) : t("mobile.library.saveClipA11y", "Save {title}", { title: clip.title })}
        style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: pressed ? alpha(a.color, "22") : "transparent" })}
      >
        <Icon name={save.on ? "bookmark" : "bookmark-border"} size={20} color={save.on ? a.text : colors.textMuted} />
      </Pressable>
    </View>
  );
}

export interface ClipTileProps {
  clip: Pick<C.LibraryClip, "id" | "title" | "posterUrl" | "durationSec" | "likeCount" | "theme" | "myReaction">;
  width: number;
  onPress: () => void;
  /** Show the theme name under the title (Following feed). */
  showTheme?: boolean;
  /** Full clip → show react / save buttons under the tile (theme grid, Following). */
  actions?: C.LibraryClip;
}

export const ClipTile = memo(function ClipTile({ clip, width, onPress, showTheme, actions }: ClipTileProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("library");
  const time = duration(clip.durationSec);
  const emoji = clip.theme.emoji ?? a.emoji;

  const tile = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        clip.title,
        showTheme ? clip.theme.name : null,
        time ? t("mobile.content.durationLongA11y", "{time} long", { time }) : null,
        t.plural("mobile.content.reactionsCount", clip.likeCount, { one: "{count} reaction", other: "{count} reactions" }),
      ]
        .filter(Boolean)
        .join(". ")}
      accessibilityHint={t("mobile.content.playsClip", "Plays the clip")}
      style={({ pressed }) => ({ width, gap: spacing.xs + 2, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <Cover uri={clip.posterUrl} emoji={emoji} palette={{ color: a.color, deep: areas.saved.deep }} aspectRatio={3 / 4} rounded={radius.lg + 2} thumb>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }} pointerEvents="none">
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassOnMedia }}>
            <Icon name="play-arrow" size={26} color={colors.onHero} />
          </View>
        </View>
        {time ? (
          <View style={{ position: "absolute", right: spacing.sm, bottom: spacing.sm, paddingHorizontal: spacing.xs + 2, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: colors.scrim }}>
            <AppText variant="pill" style={{ color: colors.onHero, fontVariant: ["tabular-nums"] }}>
              {time}
            </AppText>
          </View>
        ) : null}
      </Cover>
      <AppText variant="label" numberOfLines={2} style={{ fontWeight: "700" }}>
        {clip.title}
      </AppText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        {actions ? null : (
          <>
            <Icon name={clip.myReaction ? "favorite" : "favorite-border"} size={14} color={a.text} />
            <AppText variant="caption" style={{ color: a.text, fontWeight: "700" }}>
              {compact(clip.likeCount)}
            </AppText>
          </>
        )}
        {showTheme ? (
          <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
            {actions ? "" : "· "}
            {emoji} {clip.theme.name}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
  if (!actions) return tile;
  return (
    <View style={{ width, gap: spacing.xxs }}>
      {tile}
      <ClipTileActions clip={actions} />
    </View>
  );
});
