/**
 * Stream cards from the designs. Streams have no picture of their own (spec),
 * so each gets a steady scene photo (`fallbackArt`):
 *  - LiveCard: photo with a LIVE pill, then title and "Category · Host · 312".
 *  - LiveCard `showStatus` (My streams): a text card with the timing line, a
 *    status pill and the footer actions.
 */
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Cover } from "@/features/content";
import { useT, type TFunction } from "@/lib/i18n";
import { isJustNow, timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, SensitiveBadge, useCardLook } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";
import { safeHex } from "../hooks";
import { LivePill, MediaPill, RecordingPill, StreamStatusPill, VerifiedOwnerBadge, ViewerPill } from "./LiveBadges";

export function streamPalette(stream: Pick<L.LiveStreamCard, "category">, fallback: { color: string; deep: string }) {
  const c = safeHex(stream.category?.color);
  return c ? { color: c, deep: fallback.deep } : fallback;
}

/** Photo with overlays (16:9 unless `aspectRatio`). `children` render centred on top (e.g. a Watch button). */
export function StreamThumb({ stream, viewers, rounded, aspectRatio = 16 / 9, stage, children }: { stream: L.LiveStreamCard; viewers?: number; rounded?: number; aspectRatio?: number; /** Watching page: red "LIVE 12:04" pill and viewers on the right. */ stage?: boolean; children?: ReactNode }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const count = viewers ?? stream.viewerCount;
  return (
    <Cover uri={null} fallback={stream.id} emoji={stream.category?.emoji ?? "📡"} palette={{ color: colors.brand, deep: colors.brand }} aspectRatio={aspectRatio} rounded={rounded}>
      {children ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(10,8,24,0.35)" }} pointerEvents="none" /> : null}
      <View style={{ position: "absolute", top: spacing.sm + 2, left: spacing.sm + 2, right: spacing.sm + 2, flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        {stream.status === "LIVE" ? (
          <>
            <LivePill small glass={!stage} since={stage ? stream.startedAt : undefined} />
            {stage ? <View style={{ flex: 1 }} /> : null}
            {viewers !== undefined ? <ViewerPill count={count} /> : null}
          </>
        ) : stream.status === "IDLE" ? (
          <MediaPill icon="schedule" label={t("mobile.live.startingSoon", "Starting soon")} />
        ) : (
          <MediaPill icon="stop-circle" label={t("mobile.live.ended", "Ended")} />
        )}
        {stream.recording && stream.status === "LIVE" ? <RecordingPill /> : null}
      </View>
      {children ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", padding: spacing.md }}>{children}</View> : null}
    </Cover>
  );
}

export interface LiveCardProps {
  stream: L.LiveStreamCard;
  onPress: () => void;
  /** Footer actions (sibling of the tappable area — Design.md §7). */
  footer?: ReactNode;
  /** My streams: a text card with the status pill + timing line. */
  showStatus?: boolean;
  /** Under a category's own heading, where every card would repeat it. */
  hideCategory?: boolean;
}

function whenLine(t: TFunction, s: L.LiveStreamCard): string {
  if (s.status === "LIVE" && s.startedAt) {
    const ago = timeAgo(s.startedAt);
    return isJustNow(s.startedAt) ? t("mobile.live.startedJustNow", "Started just now") : t("mobile.live.startedAgo", "Started {ago} ago", { ago });
  }
  if (s.status === "ENDED" && s.endedAt) {
    if (isJustNow(s.endedAt)) return t("mobile.live.endedJustNow", "Ended just now");
    const day = t.date(s.endedAt, { day: "numeric", month: "short" });
    const mins = s.startedAt ? Math.round((new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 60000) : 0;
    if (mins <= 0) return day;
    const length = mins >= 60 ? t("mobile.live.lengthHoursMinutes", "{h} h {m} min", { h: Math.floor(mins / 60), m: mins % 60 }) : t("mobile.live.lengthMinutes", "{m} min", { m: mins });
    return `${day} · ${length}`;
  }
  if (s.status === "IDLE") return t("mobile.live.readyWhenYouAre", "Ready when you are");
  return "";
}

function a11yLabel(t: TFunction, stream: L.LiveStreamCard): string {
  return stream.status === "LIVE"
    ? t("mobile.live.cardA11yLive", "{title}, by {name}, live, {count} watching", { title: stream.title, name: stream.ownerName, count: stream.viewerCount })
    : stream.status === "ENDED"
      ? t("mobile.live.cardA11yEnded", "{title}, by {name}, ended", { title: stream.title, name: stream.ownerName })
      : t("mobile.live.cardA11yIdle", "{title}, by {name}, not started", { title: stream.title, name: stream.ownerName });
}

export function LiveCard({ stream, onPress, footer, showStatus, hideCategory }: LiveCardProps) {
  const { spacing, motion } = useTheme();
  const card = useCardLook();
  const t = useT();

  if (showStatus) {
    const meta = [whenLine(t, stream), stream.viewerPeak ? t("mobile.live.peak", "Peak {count}", { count: t.number(stream.viewerPeak) }) : null, stream.visibility === "UNLISTED" ? t("mobile.live.unlisted", "Unlisted") : null]
      .filter(Boolean)
      .join(" · ");
    return (
      <View style={{ ...card, overflow: "hidden" }}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={a11yLabel(t, stream)}
          style={({ pressed }) => ({ paddingHorizontal: spacing.lg - 2, paddingTop: spacing.lg - 2, paddingBottom: footer ? spacing.sm : spacing.lg - 2, gap: spacing.xs, opacity: pressed ? 0.8 : 1 })}
        >
          <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700" }}>{stream.title}</AppText>
          {meta || stream.category ? (
            <AppText variant="caption" tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
              {[stream.category?.name, meta].filter(Boolean).join(" · ")}
            </AppText>
          ) : null}
          <View style={{ marginTop: spacing.xs + 2, flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            <StreamStatusPill status={stream.status} />
            <SensitiveBadge sensitive={stream.sensitive} />
          </View>
        </Pressable>
        {footer ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingHorizontal: spacing.lg - 2, paddingBottom: spacing.lg - 2, paddingTop: spacing.xs }}>{footer}</View> : null}
      </View>
    );
  }

  const meta = [hideCategory ? null : stream.category?.name, stream.ownerName, stream.status === "LIVE" ? t.number(stream.viewerCount) : null, stream.visibility === "UNLISTED" ? t("mobile.live.unlisted", "Unlisted") : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={{ flex: 1 }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={a11yLabel(t, stream)}
        style={({ pressed }) => ({ gap: 2, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
      >
        <StreamThumb stream={stream} rounded={18} aspectRatio={1.2} />
        <AppText style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "700", marginTop: spacing.sm + 2 }}>{stream.title}</AppText>
        <AppText variant="caption" tone="muted" style={{ fontSize: 13.5 }}>
          {meta}
        </AppText>
        <VerifiedOwnerBadge stream={stream} compact />
        {stream.sensitive ? (
          <View style={{ marginTop: spacing.xs }}>
            <SensitiveBadge sensitive />
          </View>
        ) : null}
        {stream.summary ? (
          <AppText variant="caption" tone="subtle" numberOfLines={2}>
            {stream.summary}
          </AppText>
        ) : null}
      </Pressable>
      {footer ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingTop: spacing.sm }}>{footer}</View> : null}
    </View>
  );
}
