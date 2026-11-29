/**
 * Native video: the poster with a big play button; tapping opens the video
 * (uploaded MP4 or the whitelisted provider player) in the in-app browser.
 * Inline native playback needs expo-video (a new dependency, not added yet).
 * The web build uses VideoPlayer.web.tsx, which plays inline.
 */
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import { mediaUrl } from "@/lib/utils/media";
import { toEmbed } from "@/lib/utils/embeds";
import { useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";

export interface VideoPlayerProps {
  /** Uploaded file ("/uploads/…") — played as is. */
  videoUrl?: string | null;
  /** Provider URL (YouTube, Vimeo…) — only whitelisted hosts play. */
  embedUrl?: string | null;
  posterUrl?: string | null;
  /** width / height; defaults to 16:9. */
  aspectRatio?: number;
  title: string;
  color: string;
}

export function videoSource(videoUrl?: string | null, embedUrl?: string | null) {
  const embed = toEmbed(embedUrl);
  return { file: mediaUrl(videoUrl), embed, link: embed ? null : embedUrl ?? null };
}

export function VideoPlayer({ videoUrl, embedUrl, posterUrl, aspectRatio = 16 / 9, title, color }: VideoPlayerProps) {
  const { colors, radius, spacing } = useTheme();
  const src = videoSource(videoUrl, embedUrl);
  const poster = mediaUrl(posterUrl) ?? src.embed?.thumbnail;
  const target = src.file ?? src.embed?.src ?? src.link;
  const ratio = Math.max(9 / 16, Math.min(aspectRatio, 21 / 9));

  return (
    <Pressable
      onPress={() => target && void WebBrowser.openBrowserAsync(target)}
      disabled={!target}
      accessibilityRole="button"
      accessibilityLabel={`Play ${title}`}
      style={{ width: "100%", aspectRatio: ratio, maxHeight: 560, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surfaceMuted }}
    >
      {poster ? <Image source={poster} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <LinearGradient colors={[color, colors.text]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm }}>
        <View style={{ width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassOnMedia }}>
          <Icon name="play-arrow" size={40} color={colors.onHero} />
        </View>
        {src.embed ? (
          <AppText variant="caption" style={{ color: colors.onHero, fontWeight: "700" }}>
            Play on {src.embed.provider}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}
