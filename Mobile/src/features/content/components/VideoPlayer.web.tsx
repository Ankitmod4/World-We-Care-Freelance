/** Web: inline <video> for uploads, a sandboxed iframe for whitelisted embeds. */
import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import { type VideoPlayerProps, useMediaBackdrop, videoSource } from "./video-source";

export { videoSource, useMediaBackdrop, type VideoPlayerProps } from "./video-source";

export function VideoPlayer({ videoUrl, embedUrl, posterUrl, aspectRatio = 16 / 9, title, paused = false }: VideoPlayerProps) {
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
  const box = { width: "100%" as const, aspectRatio: ratio, height: src.embed?.kind === "audio" ? src.embed.height : undefined, maxHeight: 560, borderRadius: radius.lg, overflow: "hidden" as const, backgroundColor: backdrop };

  if (src.file) {
    return (
      <View style={box}>
        <video ref={videoRef} src={src.file} poster={mediaUrl(posterUrl)} controls playsInline preload="metadata" aria-label={title} style={{ width: "100%", height: "100%", objectFit: "contain", background: backdrop }} />
      </View>
    );
  }
  if (src.embed) {
    return (
      <View style={box}>
        <iframe
          src={src.embed.src}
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
