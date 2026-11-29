/**
 * Broadcaster studio (owner only). Web: camera preview → Go live (POST
 * /start → WHIP publish → confirm POST /live ×6) via WhipBroadcaster.web.
 * Native: camera broadcasting opens the website broadcaster; everything
 * else is here — status, live viewers (polled), recording toggle, End
 * (confirm), share link and chat moderation (broadcaster removes any).
 */
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { env } from "@/config/env";
import { errorMessage, isApiError } from "@/lib/api";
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
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, IconButton, LoadingView, toast, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: insets.top + spacing.sm, paddingBottom: spacing.sm, paddingHorizontal: gutter }}>
      <IconButton icon="arrow-back" label="Go back" tone="glass" onPress={onBack} />
      <AppText variant="section" numberOfLines={1} style={{ flex: 1 }} accessibilityRole="header">
        {title}
      </AppText>
    </View>
  );
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/live/mine"));

export default function StudioScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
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
  const [checking, setChecking] = useState(false);
  const [ticket, setTicket] = useState<L.LiveBroadcastTicket | null>(null);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (s) setRecording(s.recording);
  }, [s?.recording]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshAll = () => {
    void q.refetch();
    void chat.refetch();
    void qc.invalidateQueries({ queryKey: liveKeys.mine });
  };

  if (q.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <TopBar title="Studio 🎙️" onBack={goBack} />
        <LoadingView />
      </View>
    );
  }
  if (q.isError || !s) {
    const missing = isApiError(q.error) && q.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <TopBar title="Studio 🎙️" onBack={goBack} />
        <View style={{ padding: gutter }}>
          {missing ? (
            <EmptyState emoji="📡" title="We couldn't find that stream" message="It may have been removed." color={a.color} actionLabel="My streams" onAction={() => router.replace("/live/mine")} />
          ) : (
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
          )}
        </View>
      </View>
    );
  }
  if (!s.isMine) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        <TopBar title="Studio 🎙️" onBack={goBack} />
        <View style={{ padding: gutter }}>
          <EmptyState emoji="🔒" title="This isn't your stream" message="Only the person who set it up can broadcast from the studio." color={a.color} actionLabel="Watch instead" onAction={() => router.replace(`/live/${s.slug}`)} />
        </View>
      </View>
    );
  }

  const ended = s.status === "ENDED";
  const count = viewers.data?.viewers ?? s.viewerCount;
  const shareUrl = `${env.apiUrl}${liveWebPath(s.slug)}`;

  const onLive = (t: L.LiveBroadcastTicket) => {
    setTicket(t);
    setRecording(t.recording);
    setPublishing(true);
    toast("You're live 🔴", "success");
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
      if (wanted && !r.recording) toast("Couldn't start recording.", "error");
      void q.refetch();
    } catch (err) {
      setRecording(!wanted);
      toast(errorMessage(err), "error");
    } finally {
      setRecBusy(false);
    }
  };

  const endBroadcast = async (): Promise<boolean> => {
    if (!(await confirmAction({ title: "End this broadcast?", message: "Everyone watching will be disconnected.", confirmText: "End", destructive: true }))) return false;
    setEnding(true);
    try {
      await liveApi.end(s.slug);
    } catch (err) {
      setEnding(false);
      toast(errorMessage(err), "error");
      return false;
    }
    await stage.current?.stop();
    setPublishing(false);
    setEnding(false);
    void qc.invalidateQueries({ queryKey: liveKeys.all });
    toast("Broadcast ended. Thank you for sharing 💛", "success");
    return true;
  };

  /** Native: ask the server whether the web broadcaster is sending video (POST /live once). */
  const checkLive = async () => {
    setChecking(true);
    try {
      const r = await liveApi.confirm(s.slug);
      if (r.live) {
        toast("You're live 🔴", "success");
        refreshAll();
      } else {
        toast(r.problem ?? "No video yet. Start the camera in the web broadcaster, then check again.", "error");
      }
    } catch (err) {
      toast(errorMessage(err) === "unreachable" ? "The streaming server didn't answer. Try again in a moment." : errorMessage(err), "error");
    } finally {
      setChecking(false);
    }
  };

  const leave = async () => {
    if (publishing && s.status === "LIVE") {
      if (await endBroadcast()) router.replace("/live");
      return;
    }
    goBack();
  };

  const share = () => {
    if (Platform.OS === "web") {
      void navigator.clipboard?.writeText(shareUrl).then(() => toast("Link copied", "success"), () => toast(shareUrl));
      return;
    }
    void Share.share(Platform.OS === "ios" ? { url: shareUrl, message: s.title } : { title: s.title, message: `${s.title} — live on World We Care\n${shareUrl}` }).catch(() => undefined);
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
        <StreamStatusPill status={s.status} />
        {s.status === "LIVE" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }} accessible accessibilityLabel={`${count} watching`}>
            <Icon name="visibility" size={16} color={colors.textMuted} />
            <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }}>
              {count.toLocaleString()} watching
            </AppText>
          </View>
        ) : null}
        <AppText variant="caption" tone="muted" style={{ flexShrink: 1 }}>
          {s.visibility === "PUBLIC" ? "Public — listed on Live while you're broadcasting" : "Unlisted — only people you send the link to"}
          {ticket ? ` · ends automatically after ${ticket.maxDurationMin} min` : ""}
        </AppText>
      </View>

      {!ended ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
          <Pressable
            onPress={() => void toggleRecording()}
            disabled={recBusy}
            accessibilityRole="switch"
            accessibilityLabel="Record this broadcast"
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
              {recording ? "Recording" : "Record"}
            </AppText>
          </Pressable>
          <Button title="Share link" size="sm" variant="secondary" icon={Platform.OS === "web" ? "link" : "share"} onPress={share} />
          {Platform.OS !== "web" && s.status === "IDLE" ? <Button title="I've started on the web" size="sm" variant="secondary" icon="refresh" loading={checking} loadingTitle="Checking…" onPress={() => void checkLive()} /> : null}
          <Button title="End" size="sm" variant="danger" icon="stop-circle" loading={ending} loadingTitle="Ending…" onPress={() => void endBroadcast().then((ok) => ok && router.replace("/live"))} />
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <Button title="Set up a new stream" size="sm" icon="add" color={a.strong} onPress={() => router.replace("/live/new")} />
          <Button title="My streams" size="sm" variant="secondary" onPress={() => router.replace("/live/mine")} />
        </View>
      )}
      {recording && !ended ? (
        <AppText variant="caption" tone="muted">
          Viewers see a “Recording” badge while this is on.
        </AppText>
      ) : null}
    </View>
  );

  const stageView = ended ? (
    <View style={{ padding: spacing.lg, borderRadius: radius.lg, backgroundColor: alpha(a.color, "12"), alignItems: "center", gap: spacing.xs }}>
      <AppText style={{ fontSize: 30, lineHeight: 36 }}>🎬</AppText>
      <AppText variant="cardTitle" align="center">
        This broadcast has ended
      </AppText>
      <AppText variant="caption" tone="muted" align="center">
        {s.viewerPeak ? `Peak audience: ${s.viewerPeak.toLocaleString()} watching. ` : ""}The chat stays readable below.
      </AppText>
    </View>
  ) : (
    <WhipBroadcaster ref={stage} stream={s} viewers={count} recording={recording} onLive={onLive} overlay={<ChatOverlay items={chat.items} />} />
  );

  const wide = width >= 960;
  const title = `${s.title} 🎙️`;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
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
