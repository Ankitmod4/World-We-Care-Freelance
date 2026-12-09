/**
 * Web: inline <video> for uploads, a sandboxed iframe for whitelisted embeds.
 * With `durationSec` given, an upload first shows the design's poster (play
 * circle + progress track) and the <video> loads and plays on the first tap.
 */
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Icon, fallbackArt } from "@/ui";
import { PlayCircle, PosterTrack } from "./video-chrome";
import { type VideoPlayerProps, useMediaBackdrop, videoSource } from "./video-source";

export { videoSource, useMediaBackdrop, type VideoPlayerProps } from "./video-source";

export function VideoPlayer({ videoUrl, embedUrl, posterUrl, aspectRatio = 16 / 9, title, paused = false, durationSec, rounded, fallback }: VideoPlayerProps) {
  const [started, setStarted] = useState(durationSec === undefined);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = videoRef.current;
    if (paused && v && !v.paused && document.pictureInPictureElement !== v) v.pause();
  }, [paused]);
  const { colors, radius, spacing } = useTheme();
  const t = useT();
  const backdrop = useMediaBackdrop();
  const src = videoSource(videoUrl, embedUrl);
  const ratio = src.embed?.kind === "audio" ? undefined : Math.max(9 / 16, Math.min(aspectRatio, 21 / 9));
  const box = { width: "100%" as const, aspectRatio: ratio, height: src.embed?.kind === "audio" ? src.embed.height : undefined, maxHeight: 560, borderRadius: rounded ?? radius.lg, overflow: "hidden" as const, backgroundColor: backdrop };
  const poster = mediaUrl(posterUrl);
  const cover = poster ?? src.embed?.thumbnail ?? (fallback ? fallbackArt(fallback) : null);
  const playable = !!src.file || (!!src.embed && src.embed.kind !== "audio");

  if (playable && !started) {
    return (
      <Pressable
        onPress={() => setStarted(true)}
        accessibilityRole="button"
        accessibilityLabel={src.embed ? t("mobile.media.playOnA11y", "Play {title} on {provider}", { title, provider: src.embed.provider }) : t("mobile.media.playA11y", "Play {title}", { title })}
        style={[box, { alignItems: "center", justifyContent: "center" }]}
      >
        {cover ? <Image source={cover} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
        <PosterTrack durationSec={durationSec} />
        <PlayCircle />
      </Pressable>
    );
  }

  if (src.file) {
    return (
      <View style={box}>
        <video ref={videoRef} src={src.file} poster={poster} controls playsInline autoPlay={durationSec !== undefined} preload="metadata" aria-label={title} style={{ width: "100%", height: "100%", objectFit: "contain", background: backdrop }} />
      </View>
    );
  }
  if (src.embed) {
    return (
      <View style={box}>
        <iframe
          src={durationSec !== undefined ? `${src.embed.src}${src.embed.src.includes("?") ? "&" : "?"}autoplay=1` : src.embed.src}
          title={src.embed.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          style={{ width: "100%", height: "100%", border: 0 }}
        />
      </View>
    );
  }
  if (src.link) {
    const link = src.link;
    return (
      <Pressable onPress={() => window.open(link, "_blank", "noopener")} accessibilityRole="link" style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}>
        <Icon name="open-in-new" size={18} />
        <AppText variant="label">{t("mobile.media.watch", "Watch {title}", { title })}</AppText>
      </Pressable>
    );
  }
  return null;
}
