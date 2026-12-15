/**
 * Watch a stream: inline HLS player (expo-video on native; native HLS or
 * hls.js on the web), LIVE pill + viewers (polled), host, category, status
 * and the live chat (SSE on the web, polling on native). Works for PUBLIC and
 * UNLISTED streams; ended streams keep a read-only chat and, when the
 * broadcast was recorded, a "Watch recording" card
 * (GET /api/user/live/[slug]/recordings → signed MP4 links, played with the
 * shared VideoPlayer, inline on every platform).
 * Cavalry: the category's safety notice above the player, a verified badge
 * by the host, and no Donate button when the category only takes donations
 * for verified responders / organisations and the host is neither.
 * Content warning: the player (and the recording) sit behind SensitiveGate
 * when the server says WARN / SIGN_IN; the host can add or remove it here.
 */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { env } from "@/config/env";
import { isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { SafetyNotice } from "@/features/cavalry";
import { DonateButton } from "@/features/money";
import { OwnContentWarningButton, VideoPlayer } from "@/features/content";
import { donationsOpen, liveKeys, liveWebPath, LiveChat, LivePlayer, StreamStatusPill, useLiveChat, useLiveRecordings, useLiveStream, useLiveViewers, VerifiedOwnerBadge } from "@/features/live";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, Chip, EmptyState, ErrorView, IconButton, LoadingView, SensitiveBadge, SensitiveGate, useBottomSpace, useCardLook, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

function shareStream(s: L.LiveStreamCard) {
  const url = `${env.apiUrl}${liveWebPath(s.slug)}`;
  void Share.share(Platform.OS === "ios" ? { url, message: s.title } : { title: s.title, message: getT()("mobile.live.shareMessage", "{title} — live on World We Care\n{url}", { title: s.title, url }) }).catch(() => undefined);
}

const leave = () => (router.canGoBack() ? router.back() : router.replace("/live"));

function TopBar({ title, onShare }: { title: string; onShare?: () => void }) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: insets.top + spacing.md, paddingBottom: spacing.md, paddingHorizontal: gutter }}>
      <IconButton icon="chevron-left" label={t("mobile.live.goBack", "Go back")} tone="glass" onPress={leave} />
      <AppText style={{ flex: 1, fontSize: 16, lineHeight: 21, fontWeight: "700" }} numberOfLines={1} accessibilityRole="header">
        {title}
      </AppText>
      {onShare ? <IconButton icon="ios-share" label={t("mobile.live.shareStream", "Share this stream")} tone="glass" onPress={onShare} /> : null}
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
  const { spacing } = useTheme();
  const card = useCardLook();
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
        <Button title={t("mobile.live.tryAgain", "Try again")} size="sm" variant="tonal" onPress={() => void q.refetch()} />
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
    <View style={{ ...card, gap: spacing.sm, padding: spacing.md + 2 }}>
      <AppText variant="label" accessibilityRole="header">
        {t("mobile.live.watchRecording", "Watch recording")}
      </AppText>
      {segs.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {segs.map((sg, i) => (
            <Chip key={sg.start} label={t("mobile.live.recordingPart", "Part {n} · {duration}", { n: t.number(i + 1), duration: formatDuration(sg.durationSec) })} active={i === part} onPress={() => setPart(i)} />
          ))}
        </View>
      ) : null}
      <SensitiveGate gate={stream.contentGate}>
        <VideoPlayer key={current.url} videoUrl={current.url} title={
            segs.length > 1
              ? t("mobile.live.recordingOfPart", "Recording of {title}, part {n}", { title: stream.title, n: t.number(part + 1) })
              : t("mobile.live.recordingOf", "Recording of {title}", { title: stream.title })
          } color="#8B7CFF" />
      </SensitiveGate>
      <AppText variant="caption" tone="muted">
        {t("mobile.live.recordedAgo", "{duration} · recorded {ago}", { duration: formatDuration(current.durationSec), ago: timeAgo(current.start) })}
      </AppText>
    </View>
  );
}

export default function WatchStreamScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { spacing, gold, typography } = useTheme();
  const t = useT();
  const bottom = useBottomSpace();
  const gutter = usePageGutter();
  const { width } = useWindowDimensions();
  const qc = useQueryClient();
  const q = useLiveStream(slug);
  const s = q.data?.stream;
  const viewers = useLiveViewers(slug, s?.status);
  const chat = useLiveChat(slug, s?.status);

  if (q.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: "transparent" }}>
        <TopBar title={t("mobile.live.watchTitle", "Live")} />
        <LoadingView />
      </View>
    );
  }
  if (q.isError || !s) {
    const missing = isApiError(q.error) && q.error.status === 404;
    // A class broadcast someone isn't enrolled in: point them to the course instead.
    const classCourse = isApiError(q.error) && q.error.code === "CLASS_ONLY" ? (q.error.body?.course as { courseSlug?: string; courseTitle?: string } | undefined) : undefined;
    return (
      <View style={{ flex: 1, backgroundColor: "transparent" }}>
        <TopBar title={t("mobile.live.watchTitle", "Live")} />
        <View style={{ padding: gutter }}>
          {classCourse?.courseSlug ? (
            <EmptyState
              emoji="🎓"
              title={t("mobile.live.classOnly", "This is a class")}
              message={t("mobile.live.classOnlyHint", "Only students enrolled in “{course}” can watch it. Enrol in the course to join its classes.", { course: classCourse.courseTitle ?? "" })}
              actionLabel={t("mobile.live.seeCourse", "See the course")}
              onAction={() => router.replace(`/education/courses/${classCourse.courseSlug}`)}
            />
          ) : missing ? (
            <EmptyState emoji="📡" title={t("mobile.live.notFound", "We couldn't find that stream")} message={t("mobile.live.notFoundHint", "The link may be wrong, or the stream was removed.")} actionLabel={t("mobile.live.seeWhosLive", "See who's live")} onAction={() => router.replace("/live")} />
          ) : (
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
          )}
        </View>
      </View>
    );
  }

  const count = viewers.data?.viewers ?? s.viewerCount;
  const wide = width >= 960;
  const donatable = s.status === "LIVE" && !s.isMine;
  const canDonate = donationsOpen(s);
  const safety = s.category?.safetyNotice ? <SafetyNotice text={s.category.safetyNotice} /> : null;
  const refresh = () => {
    void q.refetch();
    void chat.refetch();
  };

  const info = (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        {s.status !== "LIVE" ? <StreamStatusPill status={s.status} /> : null}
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
        <SensitiveBadge sensitive={s.sensitive} />
        {s.recording && s.status === "LIVE" ? (
          <AppText variant="caption" style={{ color: gold, fontWeight: "600" }} accessibilityLabel={t("mobile.live.beingRecordedA11y", "This broadcast is being recorded")}>
            {t("mobile.live.recordingBadge", "● Recording")}
          </AppText>
        ) : null}
      </View>
      <AppText style={typography.heading} accessibilityRole="header">
        {s.title}
      </AppText>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
        <Pressable
          onPress={s.ownerUserId ? () => router.push(`/u/${s.ownerUserId}`) : undefined}
          disabled={!s.ownerUserId}
          accessibilityRole="link"
          accessibilityLabel={t("mobile.live.hostA11y", "Host: {name}. Open profile", { name: s.ownerName })}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.md - 2, minHeight: 44, flexGrow: 1, flexShrink: 1, flexBasis: 170 }}
        >
          <Avatar uri={s.ownerAvatar} name={s.ownerName} size={40} />
          <View style={{ flex: 1 }}>
            <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{s.ownerName}</AppText>
            <VerifiedOwnerBadge stream={s} compact />
            <AppText variant="caption" tone="muted">
              {s.category ? `${s.category.name}` : t("mobile.live.live", "Live")}
              {s.visibility === "UNLISTED" ? t("mobile.live.unlistedSuffix", " · Unlisted") : ""}
            </AppText>
          </View>
        </Pressable>
        {s.isMine && s.status !== "ENDED" ? <Button title={t("mobile.live.studio", "Studio")} size="sm" variant="tonal" icon="tune" onPress={() => router.push(`/live/studio/${s.slug}`)} /> : null}
        {s.isMine ? <OwnContentWarningButton kind="stream" id={s.id} sensitive={s.sensitive} locked={s.sensitiveLocked} onChanged={() => void qc.invalidateQueries({ queryKey: liveKeys.all })} /> : null}
        <DonateButton kind="live" id={s.id} name={s.ownerName} slug={s.slug} when={donatable && canDonate} variant="tonal" />
      </View>
      {donatable && !canDonate ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.cavalry.donationsVerifiedOnly", "Donations in this category go only to verified first responders and rescue organisations.")}
        </AppText>
      ) : null}
      {s.summary ? (
        <AppText tone="muted" numberOfLines={wide ? 6 : 3}>
          {s.summary}
        </AppText>
      ) : null}
      {!s.isMine ? <ReportButton kind="LIVE_STREAM" id={s.id} /> : null}
    </View>
  );

  const leaveButton = !s.isMine ? <Button title={t("mobile.live.leave", "Leave")} variant="danger" onPress={leave} accessibilityLabel={t("mobile.live.leaveA11y", "Leave this stream")} /> : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <TopBar title={s.title} onShare={() => shareStream(s)} />
      {wide ? (
        <View style={{ flex: 1, flexDirection: "row", gap: spacing.lg, paddingHorizontal: gutter > 24 ? spacing.xl : gutter, paddingBottom: bottom + spacing.md }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.lg }}>
            {safety}
            <SensitiveGate key={s.id} gate={s.status === "LIVE" ? s.contentGate : "NONE"}>
              <LivePlayer stream={s} watchUrl={q.data.watchUrl} viewers={count} onPlaybackError={() => void q.refetch()} />
            </SensitiveGate>
            <RecordingCard stream={s} />
            {info}
            {leaveButton}
          </ScrollView>
          <LiveChat chat={chat} stream={s} onRefresh={refresh} style={{ width: 360, flex: 0 }} />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: bottom + spacing.lg }}>
          {safety ? <View style={{ paddingHorizontal: gutter, paddingBottom: spacing.md }}>{safety}</View> : null}
          <SensitiveGate key={s.id} gate={s.status === "LIVE" ? s.contentGate : "NONE"} rounded={0}>
            <LivePlayer stream={s} watchUrl={q.data.watchUrl} viewers={count} onPlaybackError={() => void q.refetch()} rounded={0} />
          </SensitiveGate>
          <View style={{ gap: spacing.lg, paddingHorizontal: gutter, paddingTop: spacing.lg }}>
            <RecordingCard stream={s} />
            {info}
            <LiveChat chat={chat} stream={s} onRefresh={refresh} style={{ height: 380, flex: 0 }} />
            {leaveButton}
          </View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
