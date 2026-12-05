/**
 * Broadcaster studio (owner only). Camera preview → Go live (POST /start →
 * WHIP publish → confirm POST /live ×6) via the platform WhipBroadcaster:
 * browser WebRTC on web (WhipBroadcaster.web.tsx), react-native-webrtc on
 * iOS/Android (WhipBroadcaster.tsx — needs the app build, not Expo Go).
 * Also here: status, live viewers (polled), recording toggle, End
 * (confirm), share link and chat moderation (broadcaster removes any).
 */
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { env } from "@/config/env";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import {
  ChatOverlay,
  LiveChat,
  liveApi,
  liveKeys,
  liveWebPath,
  StreamStatusPill,
  useLiveChat,
  useLiveStream,
  useLiveViewers,
  WhipBroadcaster,
  type BroadcasterHandle,
} from "@/features/live";
import { alpha, useArea, usePageGround, useTheme, useTintedFill } from "@/theme";
import { AppText, Button, Emoji, EmptyState, ErrorView, Icon, IconButton, LoadingView, toast, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: insets.top + spacing.sm, paddingBottom: spacing.sm, paddingHorizontal: gutter }}>
      <IconButton icon="arrow-back" label={t("mobile.live.goBack", "Go back")} tone="glass" onPress={onBack} />
      <AppText variant="section" style={{ flex: 1 }} accessibilityRole="header">
        {title}
      </AppText>
    </View>
  );
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/live/mine"));

export default function StudioScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const ground = usePageGround();
  const a = useArea("live");
  const t = useT();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { width } = useWindowDimensions();
  const stage = useRef<BroadcasterHandle>(null);

  const q = useLiveStream(slug);
  const s = q.data?.stream;
  const viewers = useLiveViewers(slug, s?.status);
  const chat = useLiveChat(slug, s?.status);

  const [recording, setRecording] = useState(false);
  const [recBusy, setRecBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const [ticket, setTicket] = useState<L.LiveBroadcastTicket | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Before going live the switch shows the wish (recording starts when video
  // arrives); once live it shows whether a recording is actually running.
  useEffect(() => {
    if (s) setRecording(s.status === "LIVE" ? s.recording : s.recordingEnabled);
  }, [s?.recording, s?.recordingEnabled, s?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving while on air, by any route (Android back, iOS swipe, the top
  // bar), asks to end the broadcast first. Without this the screen closed,
  // the video stopped, and the stream sat "LIVE" on a black picture until
  // the server noticed a minute later.
  const endRef = useRef<(() => Promise<boolean>) | null>(null);
  const disableGuard = usePreventRemove(publishing && s?.status === "LIVE", ({ repeat }) => {
    void endRef.current?.().then((ok) => {
      if (ok) repeat();
    });
  });

  const refreshAll = () => {
    void q.refetch();
    void chat.refetch();
    void qc.invalidateQueries({ queryKey: liveKeys.mine });
  };

  if (q.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: ground }}>
        <TopBar title={t("mobile.live.studioTitle", "Studio")} onBack={goBack} />
        <LoadingView />
      </View>
    );
  }
  if (q.isError || !s) {
    const missing = isApiError(q.error) && q.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: ground }}>
        <TopBar title={t("mobile.live.studioTitle", "Studio")} onBack={goBack} />
        <View style={{ padding: gutter }}>
          {missing ? (
            <EmptyState emoji="📡" title={t("mobile.live.notFound", "We couldn't find that stream")} message={t("mobile.live.studioNotFoundHint", "It may have been removed.")} color={a.color} actionLabel={t("mobile.live.myStreams", "My streams")} onAction={() => router.replace("/live/mine")} />
          ) : (
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
          )}
        </View>
      </View>
    );
  }
  if (!s.isMine) {
    return (
      <View style={{ flex: 1, backgroundColor: ground }}>
        <TopBar title={t("mobile.live.studioTitle", "Studio")} onBack={goBack} />
        <View style={{ padding: gutter }}>
          <EmptyState emoji="🔒" title={t("mobile.live.notYourStream", "This isn't your stream")} message={t("mobile.live.notYourStreamHint", "Only the person who set it up can broadcast from the studio.")} color={a.color} actionLabel={t("mobile.live.watchInstead", "Watch instead")} onAction={() => router.replace(`/live/${s.slug}`)} />
        </View>
      </View>
    );
  }

  const ended = s.status === "ENDED";
  const count = viewers.data?.viewers ?? s.viewerCount;
  const shareUrl = `${env.apiUrl}${liveWebPath(s.slug)}`;

  const onLive = (tk: L.LiveBroadcastTicket) => {
    setTicket(tk);
    setRecording(tk.recording);
    setPublishing(true);
    toast(t("mobile.live.youreLiveToast", "You're live"), "success");
    refreshAll();
  };

  const toggleRecording = async () => {
    if (recBusy || ended) return;
    const wanted = !recording;
    setRecBusy(true);
    setRecording(wanted);
    try {
      const r = await liveApi.recording(s.slug, wanted);
      setRecording(r.recording);
      if (wanted && !r.recording) toast(t("mobile.live.recordingStartFailed", "Couldn't start recording."), "error");
      void q.refetch();
    } catch (err) {
      setRecording(!wanted);
      toast(errorMessage(err), "error");
    } finally {
      setRecBusy(false);
    }
  };

  const endBroadcast = async (): Promise<boolean> => {
    if (!(await confirmAction({
        title: t("mobile.live.endConfirmTitle", "End this broadcast?"),
        message: t("mobile.live.endConfirmMessage", "Everyone watching will be disconnected."),
        confirmText: t("mobile.live.end", "End"),
        destructive: true,
      }))) return false;
    setEnding(true);
    try {
      await liveApi.end(s.slug);
    } catch (err) {
      setEnding(false);
      toast(errorMessage(err), "error");
      return false;
    }
    disableGuard();
    await stage.current?.stop();
    setPublishing(false);
    setEnding(false);
    void qc.invalidateQueries({ queryKey: liveKeys.all });
    toast(t("mobile.live.endedThanks", "Broadcast ended. Thank you for sharing"), "success");
    return true;
  };

  endRef.current = endBroadcast;

  const leave = async () => {
    if (publishing && s.status === "LIVE") {
      if (await endBroadcast()) router.replace("/live");
      return;
    }
    goBack();
  };

  const share = () => {
    if (Platform.OS === "web") {
      void navigator.clipboard?.writeText(shareUrl).then(() => toast(t("mobile.live.linkCopied", "Link copied"), "success"), () => toast(shareUrl));
      return;
    }
    void Share.share(Platform.OS === "ios" ? { url: shareUrl, message: s.title } : { title: s.title, message: t("mobile.live.shareMessage", "{title} — live on World We Care\n{url}", { title: s.title, url: shareUrl }) }).catch(() => undefined);
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        <StreamStatusPill status={s.status} />
        {s.status === "LIVE" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }} accessible accessibilityLabel={t("mobile.live.watchingCount", "{count} watching", { count: t.number(count) })}>
            <Icon name="visibility" size={16} color={colors.textMuted} />
            <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }}>
              {t("mobile.live.watchingCount", "{count} watching", { count: t.number(count) })}
            </AppText>
          </View>
        ) : null}
        <AppText variant="caption" tone="muted" style={{ flexShrink: 1 }}>
          {s.visibility === "PUBLIC"
            ? t("mobile.live.studioPublic", "Public — listed on Live while you're broadcasting")
            : t("mobile.live.studioUnlisted", "Unlisted — only people you send the link to")}
          {ticket ? t("mobile.live.autoEndSuffix", " · ends automatically after {minutes} min", { minutes: t.number(ticket.maxDurationMin) }) : ""}
        </AppText>
      </View>

      {!ended ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
          <Pressable
            onPress={() => void toggleRecording()}
            disabled={recBusy}
            accessibilityRole="switch"
            accessibilityLabel={t("mobile.live.recordA11y", "Record this broadcast")}
            accessibilityState={{ checked: recording, busy: recBusy }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              minHeight: 44,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              borderWidth: 1.5,
              borderColor: recording ? a.strong : alpha(a.color, "55"),
              backgroundColor: recording ? alpha(a.color, "1F") : colors.surface,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            {recBusy ? <ActivityIndicator size="small" color={a.color} /> : <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: recording ? a.strong : colors.textSubtle }} />}
            <AppText variant="label" style={{ color: recording ? a.text : colors.text }}>
              {recording ? t("mobile.live.recording", "Recording") : t("mobile.live.record", "Record")}
            </AppText>
          </Pressable>
          <Button title={t("mobile.live.shareLink", "Share link")} size="sm" variant="secondary" icon={Platform.OS === "web" ? "link" : "share"} onPress={share} />
          <Button title={t("mobile.live.end", "End")} size="sm" variant="danger" icon="stop-circle" loading={ending} loadingTitle={t("mobile.live.ending", "Ending…")} onPress={() => void endBroadcast().then((ok) => ok && router.replace("/live"))} />
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <Button title={t("mobile.live.setUpNew", "Set up a new stream")} size="sm" icon="add" color={a.strong} onPress={() => router.replace("/live/new")} />
          <Button title={t("mobile.live.myStreams", "My streams")} size="sm" variant="secondary" onPress={() => router.replace("/live/mine")} />
        </View>
      )}
      {recording && !ended ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.live.recordingNote", "Viewers see a “Recording” badge while this is on.")}
        </AppText>
      ) : null}
    </View>
  );

  const stageView = ended ? (
    <View style={{ padding: spacing.lg, borderRadius: radius.lg, backgroundColor: tinted(a.color, "12"), alignItems: "center", gap: spacing.xs }}>
      <Emoji size="xl">🎬</Emoji>
      <AppText variant="cardTitle" align="center">
        {t("mobile.live.broadcastHasEnded", "This broadcast has ended")}
      </AppText>
      <AppText variant="caption" tone="muted" align="center">
        {s.viewerPeak
          ? t("mobile.live.endedPeakChat", "Peak audience: {count} watching. The chat stays readable below.", { count: t.number(s.viewerPeak) })
          : t("mobile.live.endedChat", "The chat stays readable below.")}
      </AppText>
    </View>
  ) : (
    <WhipBroadcaster ref={stage} stream={s} viewers={count} recording={recording} onLive={onLive} overlay={<ChatOverlay items={chat.items} />} />
  );

  const wide = width >= 960;
  const title = s.title;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <TopBar title={title} onBack={() => void leave()} />
      {wide ? (
        <View style={{ flex: 1, flexDirection: "row", gap: spacing.lg, paddingHorizontal: spacing.xl, paddingBottom: insets.bottom + spacing.md }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.md }}>
            {stageView}
            {controls}
          </ScrollView>
          <LiveChat chat={chat} stream={s} onRefresh={refreshAll} style={{ width: 360, flex: 0 }} />
        </View>
      ) : (
        <View style={{ flex: 1, gap: spacing.md, paddingHorizontal: gutter, paddingBottom: insets.bottom + spacing.sm }}>
          {stageView}
          {controls}
          <LiveChat chat={chat} stream={s} onRefresh={refreshAll} style={{ minHeight: 200 }} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
