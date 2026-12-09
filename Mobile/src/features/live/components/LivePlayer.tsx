/**
 * Native live player: plays the HLS manifest inline with expo-video
 * (AVPlayer / ExoPlayer). Shows "Connecting…" until the first frame and
 * "Stream offline — retrying" on errors, reloading the source with backoff;
 * every error also asks the screen to refetch the stream (it may have ended).
 * Own controls: play/pause, mute and fullscreen. Pauses when the screen loses
 * focus and reloads at the live edge when it comes back.
 * The web build uses LivePlayer.web.tsx.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useEvent, useEventListener } from "expo";
import { useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView, type VideoSource } from "expo-video";
import { useT } from "@/lib/i18n";
import { openOnWeb } from "@/lib/utils/web-path";
import { useMediaBackdrop } from "@/features/content/components/video-source";
import { useTheme } from "@/theme";
import { liveWebPath } from "../api";
import { StreamThumb } from "./LiveCard";
import { LivePill, RecordingPill, ViewerPill } from "./LiveBadges";
import { LivePhaseOverlay, MediaControl, useLiveRetry } from "./live-playback";
import { idleOrEndedNote, WatchButton, type LivePlayerProps } from "./StageParts";

export type { LivePlayerProps } from "./StageParts";

export function LivePlayer({ stream, watchUrl, viewers, onPlaybackError, rounded }: LivePlayerProps) {
  const t = useT();
  if (stream.status !== "LIVE") return <StreamThumb stream={stream} rounded={rounded}>{idleOrEndedNote(stream)}</StreamThumb>;
  if (!watchUrl) {
    return (
      <StreamThumb stream={stream} viewers={viewers} rounded={rounded} stage>
        <WatchButton label={t("mobile.live.watchOnWeb", "Watch on the web")} onPress={() => openOnWeb(liveWebPath(stream.slug))} />
      </StreamThumb>
    );
  }
  return <LiveVideo stream={stream} watchUrl={watchUrl} viewers={viewers} rounded={rounded} onPlaybackError={onPlaybackError} />;
}

function LiveVideo({ stream, watchUrl, viewers, rounded, onPlaybackError }: LivePlayerProps & { watchUrl: string }) {
  const { radius, spacing } = useTheme();
  const t = useT();
  const backdrop = useMediaBackdrop();
  const view = useRef<VideoView>(null);
  const retry = useLiveRetry(watchUrl);
  const [muted, setMuted] = useState(false);
  const focused = useRef(true);
  const left = useRef(false);
  const onError = useRef(onPlaybackError);
  onError.current = onPlaybackError;

  const source: VideoSource = { uri: watchUrl, contentType: "hls" };
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.play();
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });

  useEventListener(player, "statusChange", ({ status }) => {
    if (status === "error") {
      retry.fail();
      onError.current?.();
    } else if (status === "readyToPlay") {
      retry.playing();
    }
  });

  // Reload the manifest — fresh live edge — then play if the screen is in front.
  const reload = useCallback(() => {
    void player
      .replaceAsync({ uri: watchUrl, contentType: "hls" })
      .then(() => {
        if (focused.current) player.play();
      })
      .catch(() => retry.fail());
  }, [player, watchUrl, retry.fail]);

  // Backoff retry after an error.
  const { attempt } = retry;
  useEffect(() => {
    if (attempt > 0) reload();
  }, [attempt, reload]);

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  // Pause off-screen; on return, jump back to the live edge.
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (left.current) reload();
      return () => {
        focused.current = false;
        left.current = true;
        player.pause();
      };
    }, [player, reload]),
  );

  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 620, borderRadius: rounded ?? radius.card, overflow: "hidden", backgroundColor: backdrop }}>
      <VideoView
        ref={view}
        player={player}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        contentFit="contain"
        nativeControls={false}
        fullscreenOptions={{ enable: true }}
        allowsPictureInPicture
        accessibilityLabel={t("mobile.live.videoA11y", "{title} — live", { title: stream.title })}
      />
      <LivePhaseOverlay phase={retry.phase} />
      <View pointerEvents="none" style={{ position: "absolute", top: spacing.md, left: spacing.md, right: spacing.md, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
        <LivePill small since={stream.startedAt} />
        {stream.recording ? <RecordingPill /> : null}
        <View style={{ flex: 1 }} />
        <ViewerPill count={viewers ?? stream.viewerCount} />
      </View>
      <View style={{ position: "absolute", bottom: spacing.sm, right: spacing.sm, flexDirection: "row", gap: spacing.sm }}>
        <MediaControl icon={isPlaying ? "pause" : "play-arrow"} label={isPlaying ? t("mobile.live.pause", "Pause") : t("mobile.live.play", "Play")} onPress={() => (isPlaying ? player.pause() : player.play())} />
        <MediaControl icon={muted ? "volume-off" : "volume-up"} label={muted ? t("mobile.live.unmute", "Unmute") : t("mobile.live.mute", "Mute")} onPress={() => setMuted((m) => !m)} />
        <MediaControl icon="fullscreen" label={t("mobile.live.fullscreen", "Fullscreen")} onPress={() => void view.current?.enterFullscreen()} />
      </View>
    </View>
  );
}
