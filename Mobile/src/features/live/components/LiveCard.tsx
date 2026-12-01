/**
 * Stream thumbnail + card. Streams have no thumbnail image (spec), so the
 * art is a gradient in the category colour with its emoji, overlaid with
 * the LIVE pill, viewer count and a recording badge.
 */
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Cover } from "@/features/content";
import { useT, type TFunction } from "@/lib/i18n";
import { isJustNow, timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";
import { safeHex } from "../hooks";
import { LivePill, MediaPill, RecordingPill, StreamStatusPill, ViewerPill } from "./LiveBadges";

export function streamPalette(stream: Pick<L.LiveStreamCard, "category">, fallback: { color: string; deep: string }) {
  const c = safeHex(stream.category?.color);
  return c ? { color: c, deep: fallback.deep } : fallback;
}

/** 16:9 art with overlays. `children` render centred on top (e.g. a Watch button). */
export function StreamThumb({ stream, viewers, rounded, children }: { stream: L.LiveStreamCard; viewers?: number; rounded?: number; children?: ReactNode }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("live");
  const palette = streamPalette(stream, a);
  const count = viewers ?? stream.viewerCount;
  return (
    <Cover uri={null} emoji={stream.category?.emoji ?? a.emoji} palette={palette} rounded={rounded}>
      <LinearGradient colors={[colors.glassOnMedia, "transparent"]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: "45%" }} pointerEvents="none" />
      <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        {stream.status === "LIVE" ? (
          <>
            <LivePill small />
            <ViewerPill count={count} />
          </>
        ) : stream.status === "IDLE" ? (
          <MediaPill icon="schedule" label={t("mobile.live.startingSoon", "Starting soon")} />
        ) : (
          <MediaPill icon="stop-circle" label={t("mobile.live.ended", "Ended")} />
        )}
        {stream.recording && stream.status === "LIVE" ? <RecordingPill /> : null}
      </View>
      {children ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>{children}</View> : null}
    </Cover>
  );
}

export interface LiveCardProps {
  stream: L.LiveStreamCard;
  onPress: () => void;
  /** Footer actions (sibling of the tappable area — Design.md §7). */
  footer?: ReactNode;
  /** Show the status chip + timing line (My streams). */
  showStatus?: boolean;
}

function whenLine(t: TFunction, s: L.LiveStreamCard): string {
  if (s.status === "LIVE" && s.startedAt) {
    const ago = timeAgo(s.startedAt);
    return isJustNow(s.startedAt) ? t("mobile.live.startedJustNow", "Started just now") : t("mobile.live.startedAgo", "Started {ago} ago", { ago });
  }
  if (s.status === "ENDED" && s.endedAt) {
    const ago = timeAgo(s.endedAt);
    return isJustNow(s.endedAt) ? t("mobile.live.endedJustNow", "Ended just now") : t("mobile.live.endedAgoLong", "Ended {ago} ago", { ago });
  }
  if (s.status === "IDLE") return t("mobile.live.readyWhenYouAre", "Ready when you are");
  return "";
}

export function LiveCard({ stream, onPress, footer, showStatus }: LiveCardProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
  const t = useT();
  const meta = [
    showStatus ? whenLine(t, stream) : null,
    showStatus && stream.viewerPeak ? t("mobile.live.peak", "Peak {count}", { count: t.number(stream.viewerPeak) }) : null,
    stream.visibility === "UNLISTED" ? t("mobile.live.unlisted", "Unlisted") : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const a11y =
    stream.status === "LIVE"
      ? t("mobile.live.cardA11yLive", "{title}, by {name}, live, {count} watching", { title: stream.title, name: stream.ownerName, count: stream.viewerCount })
      : stream.status === "ENDED"
        ? t("mobile.live.cardA11yEnded", "{title}, by {name}, ended", { title: stream.title, name: stream.ownerName })
        : t("mobile.live.cardA11yIdle", "{title}, by {name}, not started", { title: stream.title, name: stream.ownerName });

  return (
    <View style={{ flex: 1, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden" }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
      >
        <StreamThumb stream={stream} rounded={0} />
        <View style={{ padding: spacing.md, gap: spacing.sm }}>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
            <Avatar uri={stream.ownerAvatar} name={stream.ownerName} size={36} ringColor={stream.status === "LIVE" ? a.strong : undefined} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="cardTitle" numberOfLines={2}>
                {stream.title}
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {stream.ownerName}
                {stream.category ? ` · ${stream.category.emoji ? `${stream.category.emoji} ` : ""}${stream.category.name}` : ""}
              </AppText>
            </View>
          </View>
          {showStatus || meta ? (
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
              {showStatus ? <StreamStatusPill status={stream.status} /> : null}
              {meta ? (
                <AppText variant="caption" tone="muted" style={{ flexShrink: 1 }}>
                  {meta}
                </AppText>
              ) : null}
            </View>
          ) : null}
          {stream.summary && !showStatus ? (
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {stream.summary}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {footer ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>{footer}</View> : null}
    </View>
  );
}
