/**
 * Clip cards from the designs: the grid tile (photo, title, meta), the list
 * row (wide thumbnail with a duration badge, title, "Theme · meta") and the
 * duration badge itself. Clips without a poster get a steady scene photo.
 */
import { memo, useCallback } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { libraryApi } from "../api";
import { compact, duration } from "../format";
import { contentKeys, useOptimisticToggle } from "../hooks";
import { Cover } from "./Cover";

/** Width of one tile in a 2-column grid inside the page gutter. */
export function useClipGridWidth(gap: number): number {
  const { width } = useWindowDimensions();
  const gutter = usePageGutter();
  return Math.floor((width - gutter * 2 - gap) / 2);
}

/** Dark "2:14" badge in the bottom-right corner of a poster. */
export function DurationBadge({ seconds }: { seconds: number | null | undefined }) {
  const { spacing, colors } = useTheme();
  const time = duration(seconds ?? null);
  if (!time) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", right: spacing.sm, bottom: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: 10, backgroundColor: "rgba(20,18,30,0.72)" }}>
      <AppText style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "700", color: colors.onHero, fontVariant: ["tabular-nums"] }}>{time}</AppText>
    </View>
  );
}

function reactionsLine(t: TFunction, count: number): string {
  return t.plural("mobile.library.reactionsShort", count, { one: "{count} reaction", other: "{count} reactions" }, { count: compact(count) });
}

function spoken(t: TFunction, clip: Pick<C.LibraryClip, "title" | "durationSec" | "likeCount" | "theme">, showTheme?: boolean): string {
  const time = duration(clip.durationSec);
  return [
    clip.title,
    showTheme ? clip.theme.name : null,
    time ? t("mobile.content.durationLongA11y", "{time} long", { time }) : null,
    t.plural("mobile.content.reactionsCount", clip.likeCount, { one: "{count} reaction", other: "{count} reactions" }),
  ]
    .filter(Boolean)
    .join(". ");
}

/** Round save toggle sitting on a poster (optimistic; keeps Saved and the player in sync). */
function ClipSaveButton({ clip }: { clip: C.LibraryClip }) {
  const { colors, gold, spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const sendSave = useCallback(async () => {
    const r = await libraryApi.save(clip.id);
    return { on: r.saved, count: r.saveCount };
  }, [clip.id]);
  const settled = useCallback(() => {
    void qc.invalidateQueries({ queryKey: queryKeys.saved.clips });
    void qc.invalidateQueries({ queryKey: [...contentKeys.library.all, "clip", clip.id] });
  }, [qc, clip.id]);
  const save = useOptimisticToggle({ on: clip.saved, count: clip.saveCount }, sendSave, settled);
  return (
    <Pressable
      onPress={() => void save.toggle()}
      accessibilityRole="button"
      accessibilityState={{ selected: save.on, busy: save.pending }}
      accessibilityLabel={save.on ? t("mobile.library.unsaveClipA11y", "Saved. Tap to remove {title} from Saved", { title: clip.title }) : t("mobile.library.saveClipA11y", "Save {title}", { title: clip.title })}
      hitSlop={6}
      style={({ pressed }) => ({
        position: "absolute",
        top: spacing.sm,
        right: spacing.sm,
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(20,18,30,0.55)",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name={save.on ? "bookmark" : "bookmark-border"} size={17} color={save.on ? gold : colors.onHero} />
    </Pressable>
  );
}

export interface ClipTileProps {
  clip: Pick<C.LibraryClip, "id" | "title" | "posterUrl" | "durationSec" | "likeCount" | "theme" | "myReaction">;
  width: number;
  onPress: () => void;
  /** Show the theme name in the meta line (Following feed). */
  showTheme?: boolean;
  /** Full clip → a save toggle on the poster (theme grid, Following). */
  actions?: C.LibraryClip;
}

/** Grid tile (theme page, "Next up"): rounded photo, bold title, muted meta. */
export const ClipTile = memo(function ClipTile({ clip, width, onPress, showTheme, actions }: ClipTileProps) {
  const { colors, spacing, motion } = useTheme();
  const t = useT();
  const meta = [showTheme ? clip.theme.name : null, reactionsLine(t, clip.likeCount)].filter(Boolean).join(" · ");
  return (
    <View style={{ width }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={spoken(t, clip, showTheme)}
        accessibilityHint={t("mobile.content.playsClip", "Plays the clip")}
        style={({ pressed }) => ({ gap: spacing.xs, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
      >
        <Cover uri={clip.posterUrl} fallback={clip.id} emoji={clip.theme.emoji ?? "🎬"} palette={{ color: colors.brand, deep: colors.brand }} aspectRatio={1.57} rounded={18} thumb>
          <DurationBadge seconds={clip.durationSec} />
        </Cover>
        <AppText style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "700", marginTop: spacing.xs }}>{clip.title}</AppText>
        <AppText variant="caption" tone="muted" style={{ marginTop: -2 }}>
          {meta}
        </AppText>
      </Pressable>
      {actions ? <ClipSaveButton clip={actions} /> : null}
    </View>
  );
});

/** List row (Video library): wide thumbnail with the duration, title and "Theme · meta". */
export const ClipListRow = memo(function ClipListRow({ clip, onPress }: { clip: C.LibraryClip; onPress: () => void }) {
  const { colors, spacing, motion } = useTheme();
  const t = useT();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 360;
  const thumbW = narrow ? 112 : 128;
  return (
    <View style={{ position: "relative" }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={spoken(t, clip, true)}
        accessibilityHint={t("mobile.content.playsClip", "Plays the clip")}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md - 1, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
      >
        <Cover uri={clip.posterUrl} fallback={clip.id} emoji={clip.theme.emoji ?? "🎬"} palette={{ color: colors.brand, deep: colors.brand }} aspectRatio={null} rounded={18} thumb style={{ width: thumbW, height: Math.round(thumbW * 0.594) }}>
          <DurationBadge seconds={clip.durationSec} />
        </Cover>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "700" }}>{clip.title}</AppText>
          <AppText variant="caption" tone="muted">
            {[clip.theme.name, reactionsLine(t, clip.likeCount)].join(" · ")}
          </AppText>
        </View>
      </Pressable>
      <View style={{ position: "absolute", top: 0, left: 0, width: thumbW, height: Math.round(thumbW * 0.594) }} pointerEvents="box-none">
        <ClipSaveButton clip={clip} />
      </View>
    </View>
  );
});
