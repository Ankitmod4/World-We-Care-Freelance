/**
 * Watch a stream: player (inline HLS on the web where supported, otherwise
 * the website player), LIVE pill + viewers (polled), host, category, status
 * and the live chat (SSE on the web, polling on native). Works for PUBLIC and
 * UNLISTED streams; ended streams keep a read-only chat and, when the
 * broadcast was recorded, a "Watch recording" card
 * (GET /api/user/live/[slug]/recordings → signed MP4 links, played with the
 * shared VideoPlayer: inline on the web, in-app browser on native).
 */
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { env } from "@/config/env";
import { isApiError } from "@/lib/api";
import { timeAgo } from "@/lib/utils/time-ago";
import { DonateButton } from "@/features/money";
import { VideoPlayer } from "@/features/content";
import { liveWebPath, LiveChat, LivePlayer, LivePill, StreamStatusPill, useLiveChat, useLiveRecordings, useLiveStream, useLiveViewers } from "@/features/live";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Chip, EmptyState, ErrorView, IconButton, LoadingView, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

function shareStream(s: L.LiveStreamCard) {
  const url = `${env.apiUrl}${liveWebPath(s.slug)}`;
  void Share.share(Platform.OS === "ios" ? { url, message: s.title } : { title: s.title, message: `${s.title} — live on World We Care\n${url}` }).catch(() => undefined);
}

function TopBar({ title, onShare }: { title: string; onShare?: () => void }) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: insets.top + spacing.sm, paddingBottom: spacing.sm, paddingHorizontal: gutter }}>
      <IconButton icon="arrow-back" label="Go back" tone="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace("/live"))} />
      <AppText variant="label" numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
        {title}
      </AppText>
      {onShare ? <IconButton icon="share" label="Share this stream" onPress={onShare} /> : null}
    </View>
  );
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** "Watch recording" for an ENDED broadcast: one player per recorded segment (segments are ≤ 1 h). */
function RecordingCard({ stream }: { stream: L.LiveStreamCard }) {
  const { spacing, radius } = useTheme();
  const a = useArea("live");
  const q = useLiveRecordings(stream.slug, stream.status === "ENDED");
  const [part, setPart] = useState(0);

  if (stream.status !== "ENDED") return null;
  if (q.isPending) {
    return (
      <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
        Checking for a recording…
      </AppText>
    );
  }
  if (q.isError) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          Couldn't check for a recording.
        </AppText>
        <Button title="Try again" size="sm" variant="tonal" color={a.color} textColor={a.text} onPress={() => void q.refetch()} />
      </View>
    );
  }
  const r = q.data;
  // Never recorded / not configured: stay quiet, the "ended" note already says enough.
  if (!r.available) {
    return r.reason && r.reason !== "No recording was saved for this broadcast." && r.reason !== "Recording playback isn't set up on this site." ? (
      <AppText variant="caption" tone="muted">
        {r.reason}
      </AppText>
    ) : null;
  }
  const segs = r.recordings;
  const current = segs[Math.min(part, segs.length - 1)];
  if (!current) return null;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: alpha(a.color, "0D") }}>
      <AppText variant="label" accessibilityRole="header">
        🎬 Watch recording
      </AppText>
      {segs.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {segs.map((sg, i) => (
            <Chip key={sg.start} label={`Part ${i + 1} · ${formatDuration(sg.durationSec)}`} color={a.color} textColor={a.text} active={i === part} onPress={() => setPart(i)} />
          ))}
        </View>
      ) : null}
      <VideoPlayer key={current.url} videoUrl={current.url} title={`Recording of ${stream.title}${segs.length > 1 ? `, part ${part + 1}` : ""}`} color={a.strong} />
      <AppText variant="caption" tone="muted">
        {formatDuration(current.durationSec)} · recorded {timeAgo(current.start)}
      </AppText>
    </View>
  );
}

export default function WatchStreamScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { width } = useWindowDimensions();
  const q = useLiveStream(slug);
  const s = q.data?.stream;
  const viewers = useLiveViewers(slug, s?.status);
  const chat = useLiveChat(slug, s?.status);

  if (q.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <TopBar title="Live 🎥" />
        <LoadingView />
      </View>
    );
  }
  if (q.isError || !s) {
    const missing = isApiError(q.error) && q.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <TopBar title="Live 🎥" />
        <View style={{ padding: gutter }}>
          {missing ? (
            <EmptyState emoji="📡" title="We couldn't find that stream" message="The link may be wrong, or the stream was removed." color={a.color} actionLabel="See who's live" onAction={() => router.replace("/live")} />
          ) : (
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
          )}
        </View>
      </View>
    );
  }

  const count = viewers.data?.viewers ?? s.viewerCount;
  const wide = width >= 960;
  const refresh = () => {
    void q.refetch();
    void chat.refetch();
  };

  const info = (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        {s.status === "LIVE" ? <LivePill small /> : <StreamStatusPill status={s.status} />}
        {s.status === "LIVE" ? (
          <AppText variant="caption" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
            {count.toLocaleString()} watching{s.startedAt ? ` · started ${timeAgo(s.startedAt)}` : ""}
          </AppText>
        ) : s.status === "ENDED" ? (
          <AppText variant="caption" tone="muted">
            {s.endedAt ? `Ended ${timeAgo(s.endedAt)}` : "Ended"}
            {s.viewerPeak ? ` · peak ${s.viewerPeak.toLocaleString()} watching` : ""}
          </AppText>
        ) : (
          <AppText variant="caption" tone="muted">
            Starting soon
          </AppText>
        )}
        {s.recording && s.status === "LIVE" ? (
          <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: alpha(a.color, "1F") }} accessible accessibilityLabel="This broadcast is being recorded">
            <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: a.text }}>● Recording</AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="heading" numberOfLines={3}>
        {s.title}
      </AppText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Pressable
          onPress={s.ownerUserId ? () => router.push(`/u/${s.ownerUserId}`) : undefined}
          disabled={!s.ownerUserId}
          accessibilityRole="link"
          accessibilityLabel={`Host: ${s.ownerName}. Open profile`}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44, flex: 1 }}
        >
          <Avatar uri={s.ownerAvatar} name={s.ownerName} size={36} ringColor={s.status === "LIVE" ? a.strong : undefined} />
          <View style={{ flex: 1 }}>
            <AppText variant="label" numberOfLines={1}>
              {s.ownerName}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {s.category ? `${s.category.emoji ? `${s.category.emoji} ` : ""}${s.category.name}` : "Live"}
              {s.visibility === "UNLISTED" ? " · Unlisted" : ""}
            </AppText>
          </View>
        </Pressable>
        {s.isMine && s.status !== "ENDED" ? <Button title="Studio" size="sm" variant="tonal" icon="tune" color={a.strong} onPress={() => router.push(`/live/studio/${s.slug}`)} /> : null}
        <DonateButton kind="live" id={s.id} name={s.ownerName} slug={s.slug} when={s.status === "LIVE" && !s.isMine} variant="tonal" />
      </View>
      {s.summary ? (
        <AppText variant="caption" tone="muted" numberOfLines={wide ? 6 : 2}>
          {s.summary}
        </AppText>
      ) : null}
    </View>
  );

  const player = <LivePlayer stream={s} watchUrl={q.data.watchUrl} viewers={count} onPlaybackError={() => void q.refetch()} />;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <TopBar title={`${s.title} 🎥`} onShare={() => shareStream(s)} />
      {wide ? (
        <View style={{ flex: 1, flexDirection: "row", gap: spacing.lg, paddingHorizontal: gutter > 24 ? spacing.xl : gutter, paddingBottom: insets.bottom + spacing.md }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.md }}>
            {player}
            <RecordingCard stream={s} />
            {info}
          </ScrollView>
          <LiveChat chat={chat} stream={s} onRefresh={refresh} style={{ width: 360, flex: 0 }} />
        </View>
      ) : (
        <View style={{ flex: 1, gap: spacing.md, paddingHorizontal: gutter, paddingBottom: insets.bottom + spacing.sm }}>
          {player}
          <RecordingCard stream={s} />
          {info}
          <LiveChat chat={chat} stream={s} onRefresh={refresh} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
