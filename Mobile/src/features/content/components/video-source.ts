/** Shared by VideoPlayer (native) and VideoPlayer.web — kept platform-neutral. */
import { mediaUrl } from "@/lib/utils/media";
import { toEmbed } from "@/lib/utils/embeds";
import { useTheme } from "@/theme";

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
  /** Pause playback (e.g. the card scrolled out of view). Picture-in-picture keeps playing. */
  paused?: boolean;
}

export function videoSource(videoUrl?: string | null, embedUrl?: string | null) {
  const embed = toEmbed(embedUrl);
  return { file: mediaUrl(videoUrl), embed, link: embed ? null : embedUrl ?? null };
}

/** Letterbox colour behind playing video: near-black in both schemes. */
export function useMediaBackdrop(): string {
  const { scheme, colors } = useTheme();
  return scheme === "dark" ? colors.ground : colors.text;
}
