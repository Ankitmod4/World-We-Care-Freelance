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
  /**
   * Clip length. When given (even null), the poster shows the design's
   * player chrome (play circle, progress track, "0:00 / 2:14") and, on the
   * web too, the video only loads once play is tapped.
   */
  durationSec?: number | null;
  /** Corner radius; 0 for a full-bleed player. Defaults to the theme's large radius. */
  rounded?: number;
  /** Seed for a bundled scene photo (`fallbackArt`) when there is no poster. */
  fallback?: string;
}

/** "2:14" / "1:02:09" */
export function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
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
