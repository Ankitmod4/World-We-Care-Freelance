/**
 * Watch a stream: inline HLS player (expo-video on native; native HLS or
 * hls.js on the web), LIVE pill + viewers (polled), host, category, status
 * and the live chat (SSE on the web, polling on native). Works for PUBLIC and
 * UNLISTED streams; ended streams keep a read-only chat and, when the
 * broadcast was recorded, a "Watch recording" card
 * (GET /api/user/live/[slug]/recordings → signed MP4 links, played with the
 * shared VideoPlayer, inline on every platform).
 */
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { env } from "@/config/env";
import { isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { DonateButton } from "@/features/money";
import { VideoPlayer } from "@/features/content";
import { liveWebPath, LiveChat, LivePlayer, LivePill, StreamStatusPill, useLiveChat, useLiveRecordings, useLiveStream, useLiveViewers } from "@/features/live";
import { alpha, useArea, usePageGround, useTheme, useTintedFill } from "@/theme";
import { AppText, Avatar, Button, Chip, EmptyState, ErrorView, IconButton, LoadingView, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

function shareStream(s: L.LiveStreamCard) {
  const url = `${env.apiUrl}${liveWebPath(s.slug)}`;
  void Share.share(Platform.OS === "ios" ? { url, message: s.title } : { title: s.title, message: getT()("mobile.live.shareMessage", "{title} — live on World We Care\n{url}", { title: s.title, url }) }).catch(() => undefined);
}

function TopBar({ title, onShare }: { title: string; onShare?: () => void }) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: insets.top + spacing.sm, paddingBottom: spacing.sm, paddingHorizontal: gutter }}>
      <IconButton icon="arrow-back" label={t("mobile.live.goBack", "Go back")} tone="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace("/live"))} />
      <AppText variant="label" style={{ flex: 1 }} accessibilityRole="header">
        {title}
      </AppText>
      {onShare ? <IconButton icon="share" label={t("mobile.live.shareStream", "Share this stream")} onPress={onShare} /> : null}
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
  const tinted = useTintedFill();
  const a = useArea("live");
  const t = useT();
  const q = useLiveRecordings(stream.slug, stream.status === "ENDED");
  const [part, setPart] = useState(0);

  if (stream.status !== "ENDED") return null;
  if (q.isPending) {
    return (
      <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
        {t("mobile.live.checkingRecording", "Checking for a recording…")}
      </AppText>
    );
  }
  if (q.isError) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          {t("mobile.live.recordingCheckFailed", "Couldn't check for a recording.")}
        </AppText>
        <Button title={t("mobile.live.tryAgain", "Try again")} size="sm" variant="tonal" color={a.color} textColor={a.text} onPress={() => void q.refetch()} />
      </View>
    );
  }
  const r = q.data;
  // Never recorded / not configured: stay quiet, the "ended" note already says enough.
  if (!r.available) {
    return r.reason && r.reason !== "No recording was saved for this broadcast." && r.reason !== "Recording playback isn't set up on this site." ? (
      <AppText variant="caption" tone="muted">
        {t.server(r.reason)}
      </AppText>
    ) : null;
  }
  const segs = r.recordings;
  const current = segs[Math.min(part, segs.length - 1)];
  if (!current) return null;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: tinted(a.color, "0D") }}>
      <AppText variant="label" accessibilityRole="header">
        {t("mobile.live.watchRecording", "Watch recording")}
      </AppText>
      {segs.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {segs.map((sg, i) => (
            <Chip key={sg.start} label={t("mobile.live.recordingPart", "Part {n} · {duration}", { n: t.number(i + 1), duration: formatDuration(sg.durationSec) })} color={a.color} textColor={a.text} active={i === part} onPress={() => setPart(i)} />
          ))}
        </View>
      ) : null}
      <VideoPlayer key={current.url} videoUrl={current.url} title={
          segs.length > 1
            ? t("mobile.live.recordingOfPart", "Recording of {title}, part {n}", { title: stream.title, n: t.number(part + 1) })
            : t("mobile.live.recordingOf", "Recording of {title}", { title: stream.title })
        } color={a.strong} />
      <AppText variant="caption" tone="muted">
        {t("mobile.live.recordedAgo", "{duration} · recorded {ago}", { duration: formatDuration(current.durationSec), ago: timeAgo(current.start) })}
      </AppText>
    </View>
  );
}

export default function WatchStreamScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { spacing, radius } = useTheme();
  const ground = usePageGround();
  const a = useArea("live");
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { width } = useWindowDimensions();
  const q = useLiveStream(slug);
  const s = q.data?.stream;
  const viewers = useLiveViewers(slug, s?.status);
  const chat = useLiveChat(slug, s?.status);

  if (q.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: ground }}>
        <TopBar title={t("mobile.live.watchTitle", "Live")} />
        <LoadingView />
      </View>
    );
  }
  if (q.isError || !s) {
    const missing = isApiError(q.error) && q.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: ground }}>
        <TopBar title={t("mobile.live.watchTitle", "Live")} />
        <View style={{ padding: gutter }}>
          {missing ? (
            <EmptyState emoji="📡" title={t("mobile.live.notFound", "We couldn't find that stream")} message={t("mobile.live.notFoundHint", "The link may be wrong, or the stream was removed.")} color={a.color} actionLabel={t("mobile.live.seeWhosLive", "See who's live")} onAction={() => router.replace("/live")} />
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
            {s.startedAt
              ? t("mobile.live.watchingStarted", "{count} watching · started {ago}", { count: t.number(count), ago: timeAgo(s.startedAt) })
              : t("mobile.live.watchingCount", "{count} watching", { count: t.number(count) })}
          </AppText>
        ) : s.status === "ENDED" ? (
          <AppText variant="caption" tone="muted">
            {s.endedAt ? t("mobile.live.endedAgo", "Ended {ago}", { ago: timeAgo(s.endedAt) }) : t("mobile.live.ended", "Ended")}
            {s.viewerPeak ? t("mobile.live.peakSuffix", " · peak {count} watching", { count: t.number(s.viewerPeak) }) : ""}
          </AppText>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.live.startingSoon", "Starting soon")}
          </AppText>
        )}
        {s.recording && s.status === "LIVE" ? (
          <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: alpha(a.color, "1F") }} accessible accessibilityLabel={t("mobile.live.beingRecordedA11y", "This broadcast is being recorded")}>
            <AppText variant="pill" style={{ color: a.text }}>{t("mobile.live.recordingBadge", "● Recording")}</AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="heading">
        {s.title}
      </AppText>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Pressable
          onPress={s.ownerUserId ? () => router.push(`/u/${s.ownerUserId}`) : undefined}
          disabled={!s.ownerUserId}
          accessibilityRole="link"
          accessibilityLabel={t("mobile.live.hostA11y", "Host: {name}. Open profile", { name: s.ownerName })}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44, flex: 1 }}
        >
          <Avatar uri={s.ownerAvatar} name={s.ownerName} size={36} ringColor={s.status === "LIVE" ? a.strong : undefined} />
          <View style={{ flex: 1 }}>
            <AppText variant="label">
              {s.ownerName}
            </AppText>
            <AppText variant="caption" tone="muted">
              {s.category ? `${s.category.name}` : t("mobile.live.live", "Live")}
              {s.visibility === "UNLISTED" ? t("mobile.live.unlistedSuffix", " · Unlisted") : ""}
            </AppText>
          </View>
        </Pressable>
        {s.isMine && s.status !== "ENDED" ? <Button title={t("mobile.live.studio", "Studio")} size="sm" variant="tonal" icon="tune" color={a.strong} onPress={() => router.push(`/live/studio/${s.slug}`)} /> : null}
        <DonateButton kind="live" id={s.id} name={s.ownerName} slug={s.slug} when={s.status === "LIVE" && !s.isMine} variant="tonal" />
      </View>
      {s.summary ? (
        <AppText variant="caption" tone="muted" numberOfLines={wide ? 6 : 2}>
          {s.summary}
        </AppText>
      ) : null}
      {!s.isMine ? <ReportButton kind="LIVE_STREAM" id={s.id} /> : null}
    </View>
  );

  const player = <LivePlayer stream={s} watchUrl={q.data.watchUrl} viewers={count} onPlaybackError={() => void q.refetch()} />;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <TopBar title={s.title} onShare={() => shareStream(s)} />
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
