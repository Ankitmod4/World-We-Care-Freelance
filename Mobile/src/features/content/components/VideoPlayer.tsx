/**
 * Native video. Uploaded files ("/uploads/…") play inline with expo-video:
 * the poster with a big play button until the first tap, then a VideoView
 * with the platform's native controls (fullscreen and Picture in Picture
 * allowed). The player is only created once the member taps play, so a feed
 * full of videos doesn't preload them all. Playback pauses when the screen
 * loses focus (unless the video is in PiP).
 *
 * Whitelisted provider embeds (YouTube, Vimeo… via `toEmbed`) and other links
 * still open in the in-app browser. The web build uses VideoPlayer.web.tsx.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import * as WebBrowser from "expo-web-browser";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, fallbackArt } from "@/ui";
import { PlayCircle, PosterTrack } from "./video-chrome";
import { useMediaBackdrop, videoSource, type VideoPlayerProps } from "./video-source";

export { videoSource, useMediaBackdrop, type VideoPlayerProps } from "./video-source";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

export function VideoPlayer({ videoUrl, embedUrl, posterUrl, aspectRatio = 16 / 9, title, color, paused = false, durationSec, rounded, fallback }: VideoPlayerProps) {
  const { colors, radius, spacing } = useTheme();
  const t = useT();
  const backdrop = useMediaBackdrop();
  const [started, setStarted] = useState(false);
  const src = videoSource(videoUrl, embedUrl);
  const poster = mediaUrl(posterUrl) ?? src.embed?.thumbnail ?? (fallback ? fallbackArt(fallback) : undefined);
  const external = src.file ? null : src.embed?.src ?? src.link;
  const ratio = Math.max(9 / 16, Math.min(aspectRatio, 21 / 9));
  const box = { width: "100%" as const, aspectRatio: ratio, maxHeight: 560, borderRadius: rounded ?? radius.lg, overflow: "hidden" as const };
  const chrome = durationSec !== undefined;

  if (src.file && started) {
    return (
      <View style={[box, { backgroundColor: backdrop }]}>
        <InlineVideo uri={src.file} title={title} paused={paused} />
      </View>
    );
  }

  const target = src.file ?? external;
  return (
    <Pressable
      onPress={() => {
        if (src.file) setStarted(true);
        else if (external) void WebBrowser.openBrowserAsync(external);
      }}
      disabled={!target}
      accessibilityRole="button"
      accessibilityLabel={src.embed ? t("mobile.media.playOnA11y", "Play {title} on {provider}", { title, provider: src.embed.provider }) : t("mobile.media.playA11y", "Play {title}", { title })}
      style={[box, { backgroundColor: colors.surfaceMuted }]}
    >
      {poster ? <Image source={poster} style={FILL} contentFit="cover" /> : <LinearGradient colors={[color, colors.text]} style={FILL} />}
      {chrome && (src.file || src.embed) ? <PosterTrack durationSec={durationSec} /> : null}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm }}>
        <PlayCircle size={chrome ? 62 : 68} />
        {src.embed ? (
          <AppText variant="caption" style={{ color: colors.onHero, fontWeight: "700" }}>
            {t("mobile.media.playOn", "Play on {provider}", { provider: src.embed.provider })}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Mounted after the first tap: creates the player and starts playing. */
function InlineVideo({ uri, title, paused }: { uri: string; title: string; paused: boolean }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });
  const inPip = useRef(false);

  // Scrolled out of view → pause (resuming is left to the viewer).
  useEffect(() => {
    if (paused && !inPip.current) player.pause();
  }, [paused, player]);

  // Pause when the screen is left (another tab / pushed screen); PiP keeps playing.
  useFocusEffect(
    useCallback(
      () => () => {
        if (!inPip.current) player.pause();
      },
      [player],
    ),
  );

  return (
    <VideoView
      player={player}
      style={FILL}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: true }}
      allowsPictureInPicture
      onPictureInPictureStart={() => {
        inPip.current = true;
      }}
      onPictureInPictureStop={() => {
        inPip.current = false;
      }}
      accessibilityLabel={title}
    />
  );
}
