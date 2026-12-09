/**
 * Web live player: an inline <video>. Browsers that play HLS natively
 * (Safari, iOS) get the manifest as `src`; everywhere else hls.js is loaded on
 * demand (dynamic import) and attached to the element, then destroyed on
 * unmount / reload. "Connecting…" shows until playback starts; errors show
 * "Stream offline — retrying" and reload with backoff, and ask the screen to
 * refetch the stream (it may have ended). Starts muted (autoplay policy) with
 * a big unmute toggle; the browser's controls handle pause and fullscreen.
 * Only a browser with neither native HLS nor Media Source Extensions falls
 * back to the website's watch page.
 */
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type Hls from "hls.js";
import { env } from "@/config/env";
import { useMediaBackdrop } from "@/features/content/components/video-source";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { liveWebPath } from "../api";
import { StreamThumb } from "./LiveCard";
import { LivePill, RecordingPill, ViewerPill } from "./LiveBadges";
import { LivePhaseOverlay, MediaControl, useLiveRetry } from "./live-playback";
import { idleOrEndedNote, WatchButton, type LivePlayerProps } from "./StageParts";

export type { LivePlayerProps } from "./StageParts";

function nativeHls(video: HTMLVideoElement): boolean {
  return video.canPlayType("application/vnd.apple.mpegurl") !== "" || video.canPlayType("application/x-mpegURL") !== "";
}

type HlsClass = typeof Hls;
async function loadHls(): Promise<HlsClass> {
  const mod: { default?: HlsClass } | HlsClass = await import("hls.js");
  // ESM build exposes `default`; the CJS/UMD build may be the class itself.
  return "default" in mod && mod.default ? mod.default : (mod as HlsClass);
}

function openPlayer(slug: string) {
  window.open(`${env.apiUrl}${liveWebPath(slug)}`, "_blank", "noopener");
}

export function LivePlayer({ stream, watchUrl, viewers, onPlaybackError, rounded }: LivePlayerProps) {
  const [unsupported, setUnsupported] = useState(false);
  const t = useT();

  if (stream.status !== "LIVE") return <StreamThumb stream={stream} rounded={rounded}>{idleOrEndedNote(stream)}</StreamThumb>;
  if (!watchUrl || unsupported) {
    return (
      <StreamThumb stream={stream} viewers={viewers} rounded={rounded} stage>
        <WatchButton label={t("mobile.live.openPlayer", "Open the player")} onPress={() => openPlayer(stream.slug)} />
      </StreamThumb>
    );
  }
  return <LiveVideo stream={stream} watchUrl={watchUrl} viewers={viewers} rounded={rounded} onPlaybackError={onPlaybackError} onUnsupported={() => setUnsupported(true)} />;
}

function LiveVideo({ stream, watchUrl, viewers, rounded, onPlaybackError, onUnsupported }: LivePlayerProps & { watchUrl: string; onUnsupported: () => void }) {
  const { radius, spacing } = useTheme();
  const t = useT();
  const backdrop = useMediaBackdrop();
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const retry = useLiveRetry(watchUrl);
  const { attempt, fail, playing } = retry;
  const cbs = useRef({ onPlaybackError, onUnsupported });
  cbs.current = { onPlaybackError, onUnsupported };

  // (Re)attach the source on mount, URL change and every retry.
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let cancelled = false;
    let hls: Hls | null = null;
    const onFail = () => {
      if (cancelled) return;
      fail();
      cbs.current.onPlaybackError?.();
    };

    const start = () => void video.play().catch(() => undefined);
    if (nativeHls(video)) {
      video.src = watchUrl;
      start();
    } else {
      void loadHls()
        .then((HlsCtor) => {
          if (cancelled) return;
          if (!HlsCtor.isSupported()) {
            cbs.current.onUnsupported();
            return;
          }
          hls = new HlsCtor({ lowLatencyMode: true, liveDurationInfinity: true });
          hls.on(HlsCtor.Events.ERROR, (_event, data) => {
            if (data.fatal) onFail();
          });
          hls.loadSource(watchUrl);
          hls.attachMedia(video);
          start();
        })
        .catch(onFail);
    }

    return () => {
      cancelled = true;
      hls?.destroy();
      hls = null;
      video.removeAttribute("src");
      video.load();
    };
  }, [watchUrl, attempt, fail]);

  useEffect(() => {
    const video = ref.current;
    if (video) video.muted = muted;
  }, [muted]);

  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 620, borderRadius: rounded ?? radius.card, overflow: "hidden", backgroundColor: backdrop }}>
      <video
        ref={ref}
        autoPlay
        muted={muted}
        playsInline
        controls
        aria-label={t("mobile.live.videoA11y", "{title} — live", { title: stream.title })}
        onPlaying={playing}
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
        onError={() => {
          fail();
          onPlaybackError?.();
        }}
        style={{ width: "100%", height: "100%", objectFit: "contain", background: backdrop }}
      />
      <LivePhaseOverlay phase={retry.phase} />
      <View pointerEvents="none" style={{ position: "absolute", top: spacing.md, left: spacing.md, right: spacing.md, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
        <LivePill small since={stream.startedAt} />
        {stream.recording ? <RecordingPill /> : null}
        <View style={{ flex: 1 }} />
        <ViewerPill count={viewers ?? stream.viewerCount} />
      </View>
      <View style={{ position: "absolute", bottom: spacing.md, right: spacing.md }}>
        <MediaControl icon={muted ? "volume-off" : "volume-up"} label={muted ? t("mobile.live.unmute", "Unmute") : t("mobile.live.mute", "Mute")} onPress={() => setMuted((m) => !m)} />
      </View>
    </View>
  );
}
