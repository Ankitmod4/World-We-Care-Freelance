/**
 * Broadcaster studio (owner only). Camera preview → Go live (POST /start →
 * WHIP publish → confirm POST /live ×6) via the platform WhipBroadcaster:
 * browser WebRTC on web (WhipBroadcaster.web.tsx), react-native-webrtc on
 * iOS/Android (WhipBroadcaster.tsx — needs the app build, not Expo Go).
 * Also here: status, live viewers (polled), recording toggle, End
 * (confirm), share link and chat moderation (broadcaster removes any).
 */
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Share, useWindowDimensions, View } from "react-native";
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
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, IconButton, IconBadge, LoadingView, Toggle, toast, useBottomSpace, useCardLook, usePageGutter } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

/** Design header: glass ✕ square and the stream's title in the serif. */
function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  const { spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: insets.top + spacing.lg, paddingBottom: spacing.md, paddingHorizontal: gutter }}>
      <IconButton icon="close" label={t("mobile.live.closeStudio", "Close the studio")} tone="glass" onPress={onBack} />
      <AppText style={[typography.page, { flex: 1 }]} accessibilityRole="header">
        {title}
      </AppText>
    </View>
  );
}

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/live/mine"));

export default function StudioScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const qc = useQueryClient();
  const bottom = useBottomSpace();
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
      <View style={{ flex: 1, backgroundColor: "transparent" }}>
        <TopBar title={t("mobile.live.studioTitle", "Studio")} onBack={goBack} />
        <LoadingView />
      </View>
    );
  }
  if (q.isError || !s) {
    const missing = isApiError(q.error) && q.error.status === 404;
    return (
      <View style={{ flex: 1, backgroundColor: "transparent" }}>
        <TopBar title={t("mobile.live.studioTitle", "Studio")} onBack={goBack} />
        <View style={{ padding: gutter }}>
          {missing ? (
            <EmptyState emoji="📡" title={t("mobile.live.notFound", "We couldn't find that stream")} message={t("mobile.live.studioNotFoundHint", "It may have been removed.")} actionLabel={t("mobile.live.myStreams", "My streams")} onAction={() => router.replace("/live/mine")} />
          ) : (
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
          )}
        </View>
      </View>
    );
  }
  if (!s.isMine) {
    return (
      <View style={{ flex: 1, backgroundColor: "transparent" }}>
        <TopBar title={t("mobile.live.studioTitle", "Studio")} onBack={goBack} />
        <View style={{ padding: gutter }}>
          <EmptyState emoji="🔒" title={t("mobile.live.notYourStream", "This isn't your stream")} message={t("mobile.live.notYourStreamHint", "Only the person who set it up can broadcast from the studio.")} actionLabel={t("mobile.live.watchInstead", "Watch instead")} onAction={() => router.replace(`/live/${s.slug}`)} />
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

  const note = [
    s.visibility === "PUBLIC"
      ? t("mobile.live.studioPublic", "Public — listed on Live while you're broadcasting")
      : t("mobile.live.studioUnlisted", "Unlisted — only people you send the link to"),
    t("mobile.live.studioGuidelines", "Live comments follow the community guidelines; moderators can step in."),
  ].join(". ");

  const controls = (
    <View style={{ gap: spacing.md }}>
      {s.status === "LIVE" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <StreamStatusPill status={s.status} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }} accessible accessibilityLabel={t("mobile.live.watchingCount", "{count} watching", { count: t.number(count) })}>
            <Icon name="visibility" size={16} color={colors.textMuted} />
            <AppText variant="label" style={{ fontVariant: ["tabular-nums"] }}>
              {t("mobile.live.watchingCount", "{count} watching", { count: t.number(count) })}
            </AppText>
          </View>
          {ticket ? (
            <AppText variant="caption" tone="muted" style={{ flexShrink: 1 }}>
              {t("mobile.live.autoEndShort", "Ends automatically after {minutes} min", { minutes: t.number(ticket.maxDurationMin) })}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {!ended ? (
        <>
          <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md + 2 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{recording ? t("mobile.live.recording", "Recording") : t("mobile.live.recordA11y", "Record this broadcast")}</AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.live.recordingNote", "Viewers see a “Recording” badge while this is on.")}
              </AppText>
            </View>
            {recBusy ? <ActivityIndicator size="small" color={gold} /> : null}
            <Toggle value={recording} onValueChange={() => void toggleRecording()} disabled={recBusy} accessibilityLabel={t("mobile.live.recordA11y", "Record this broadcast")} />
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <View style={{ flexGrow: 1, flexBasis: 140 }}>
              <Button title={t("mobile.live.shareLink", "Share link")} variant="secondary" icon={Platform.OS === "web" ? "link" : "share"} onPress={share} />
            </View>
            {s.status === "LIVE" || publishing ? (
              <View style={{ flexGrow: 1, flexBasis: 140 }}>
                <Button title={t("mobile.live.end", "End")} variant="danger" icon="stop-circle" loading={ending} loadingTitle={t("mobile.live.ending", "Ending…")} onPress={() => void endBroadcast().then((ok) => ok && router.replace("/live"))} />
              </View>
            ) : (
              <View style={{ flexGrow: 1, flexBasis: 140 }}>
                <Button title={t("mobile.live.endWithoutGoingLive", "Cancel stream")} variant="danger" onPress={() => void endBroadcast().then((ok) => ok && router.replace("/live"))} loading={ending} loadingTitle={t("mobile.live.ending", "Ending…")} />
              </View>
            )}
          </View>
        </>
      ) : (
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <Button title={t("mobile.live.setUpNew", "Set up a new stream")} size="sm" icon="add" onPress={() => router.replace("/live/new")} />
          <Button title={t("mobile.live.myStreams", "My streams")} size="sm" variant="secondary" onPress={() => router.replace("/live/mine")} />
        </View>
      )}
    </View>
  );

  const stageView = ended ? (
    <View style={{ ...card, padding: spacing.xl, alignItems: "center", gap: spacing.sm }}>
      <IconBadge emoji="🎬" />
      <AppText variant="emptyTitle" align="center">
        {t("mobile.live.broadcastHasEnded", "This broadcast has ended")}
      </AppText>
      <AppText tone="muted" align="center">
        {s.viewerPeak
          ? t("mobile.live.endedPeakChat", "Peak audience: {count} watching. The chat stays readable below.", { count: t.number(s.viewerPeak) })
          : t("mobile.live.endedChat", "The chat stays readable below.")}
      </AppText>
    </View>
  ) : (
    <WhipBroadcaster ref={stage} stream={s} viewers={count} recording={recording} onLive={onLive} note={note} overlay={<ChatOverlay items={chat.items} />} />
  );

  const wide = width >= 960;
  const title = s.title;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <TopBar title={title} onBack={() => void leave()} />
      {wide ? (
        <View style={{ flex: 1, flexDirection: "row", gap: spacing.lg, paddingHorizontal: spacing.xl, paddingBottom: bottom + spacing.md }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.lg }}>
            {stageView}
            {controls}
          </ScrollView>
          <LiveChat chat={chat} stream={s} onRefresh={refreshAll} style={{ width: 360, flex: 0 }} />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.lg, paddingHorizontal: gutter, paddingBottom: bottom + spacing.md }}>
          {stageView}
          {controls}
          <LiveChat chat={chat} stream={s} onRefresh={refreshAll} style={{ height: 360, flex: 0 }} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
