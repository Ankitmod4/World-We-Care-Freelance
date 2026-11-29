/**
 * Web live player: an inline <video> on browsers that play HLS natively
 * (Safari, iOS). Others can't play .m3u8 without hls.js (a new dependency),
 * so they get "Open the player", which opens the website watch page.
 */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { env } from "@/config/env";
import { useTheme } from "@/theme";
import { liveWebPath } from "../api";
import { StreamThumb } from "./LiveCard";
import { LivePill, RecordingPill, ViewerPill } from "./LiveBadges";
import { idleOrEndedNote, StageNote, WatchButton, type LivePlayerProps } from "./StageParts";

export type { LivePlayerProps } from "./StageParts";

function canPlayHls(): boolean {
  if (typeof document === "undefined") return false;
  const v = document.createElement("video");
  return v.canPlayType("application/vnd.apple.mpegurl") !== "" || v.canPlayType("application/x-mpegURL") !== "";
}

function openPlayer(slug: string) {
  window.open(`${env.apiUrl}${liveWebPath(slug)}`, "_blank", "noopener");
}

export function LivePlayer({ stream, watchUrl, viewers, onPlaybackError }: LivePlayerProps) {
  const { colors, radius, spacing } = useTheme();
  const [hls, setHls] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => setHls(canPlayHls()), []);
  useEffect(() => setFailed(false), [watchUrl]);

  if (stream.status !== "LIVE") return <StreamThumb stream={stream}>{idleOrEndedNote(stream)}</StreamThumb>;

  if (!watchUrl || !hls || failed) {
    return (
      <StreamThumb stream={stream} viewers={viewers}>
        <View style={{ alignItems: "center", gap: spacing.sm }}>
          {failed ? <StageNote emoji="📡" title="The picture dropped" message="It may be reconnecting. Try the player on the website." /> : null}
          <WatchButton label="Open the player" onPress={() => openPlayer(stream.slug)} />
        </View>
      </StreamThumb>
    );
  }

  return (
    <View style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 620, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.text }}>
      <video
        src={watchUrl}
        autoPlay
        muted
        playsInline
        controls
        aria-label={`${stream.title} — live`}
        onError={() => {
          setFailed(true);
          onPlaybackError?.();
        }}
        style={{ width: "100%", height: "100%", objectFit: "contain", background: colors.text }}
      />
      <View pointerEvents="none" style={{ position: "absolute", top: spacing.sm, left: spacing.sm, flexDirection: "row", gap: spacing.xs }}>
        <LivePill small />
        <ViewerPill count={viewers ?? stream.viewerCount} />
        {stream.recording ? <RecordingPill /> : null}
      </View>
    </View>
  );
}
