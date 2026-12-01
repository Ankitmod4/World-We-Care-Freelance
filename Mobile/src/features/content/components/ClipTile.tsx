/** Poster tile for clip grids and "Next up" strips: poster, duration badge, title, ♥ count. */
import { memo } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { useT } from "@/lib/i18n";
import { areas, useArea, useTheme } from "@/theme";
import { AppText, Icon, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { compact, duration } from "../format";
import { Cover } from "./Cover";

/** Width of one tile in a 2-column grid inside the page gutter. */
export function useClipGridWidth(gap: number): number {
  const { width } = useWindowDimensions();
  const gutter = usePageGutter();
  return Math.floor((width - gutter * 2 - gap) / 2);
}

export interface ClipTileProps {
  clip: Pick<C.LibraryClip, "id" | "title" | "posterUrl" | "durationSec" | "likeCount" | "theme" | "myReaction">;
  width: number;
  onPress: () => void;
  /** Show the theme name under the title (Following feed). */
  showTheme?: boolean;
}

export const ClipTile = memo(function ClipTile({ clip, width, onPress, showTheme }: ClipTileProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("library");
  const time = duration(clip.durationSec);
  const emoji = clip.theme.emoji ?? a.emoji;

  return (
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
      <Cover uri={clip.posterUrl} emoji={emoji} palette={{ color: a.color, deep: areas.saved.deep }} aspectRatio={3 / 4} rounded={radius.lg + 2}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }} pointerEvents="none">
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassOnMedia }}>
            <Icon name="play-arrow" size={26} color={colors.onHero} />
          </View>
        </View>
        {time ? (
          <View style={{ position: "absolute", right: spacing.sm, bottom: spacing.sm, paddingHorizontal: spacing.xs + 2, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: colors.scrim }}>
            <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: colors.onHero, fontVariant: ["tabular-nums"] }}>{time}</AppText>
          </View>
        ) : null}
      </Cover>
      <AppText variant="label" numberOfLines={2} style={{ fontWeight: "700" }}>
        {clip.title}
      </AppText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        <Icon name={clip.myReaction ? "favorite" : "favorite-border"} size={14} color={a.text} />
        <AppText variant="caption" style={{ color: a.text, fontWeight: "700" }}>
          {compact(clip.likeCount)}
        </AppText>
        {showTheme ? (
          <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
            · {emoji} {clip.theme.name}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
});
