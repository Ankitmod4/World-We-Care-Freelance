/**
 * Port of the website's embed whitelist (worldwecare.com/src/lib/embeds.ts).
 * Only these providers become a player; anything else stays a plain link.
 * IDs are limited to [A-Za-z0-9_-] so a crafted URL can't change the origin.
 */
export interface EmbedInfo {
  /** Safe player URL. */
  src: string;
  provider: string;
  kind: "video" | "audio";
  height?: number;
  title: string;
  thumbnail?: string;
}

const ID = /^[A-Za-z0-9_-]+$/;
const safeId = (raw: string | null | undefined) => (raw && ID.test(raw.trim()) ? raw.trim() : null);

function yt(id: string): EmbedInfo {
  return { src: `https://www.youtube.com/embed/${id}`, provider: "YouTube", kind: "video", title: "YouTube video", thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` };
}

export function toEmbed(raw: string | null | undefined): EmbedInfo | null {
  if (!raw?.trim()) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    const id = safeId(parts[0]);
    return id ? yt(id) : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    let id: string | null = null;
    if (u.pathname === "/watch") id = safeId(u.searchParams.get("v"));
    else if (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") id = safeId(parts[1]);
    return id ? yt(id) : null;
  }
  if (host === "vimeo.com") {
    const id = safeId(parts[0]);
    return id && /^\d+$/.test(id) ? { src: `https://player.vimeo.com/video/${id}`, provider: "Vimeo", kind: "video", title: "Vimeo video" } : null;
  }
  if (host === "player.vimeo.com" && parts[0] === "video") {
    const id = safeId(parts[1]);
    return id ? { src: `https://player.vimeo.com/video/${id}`, provider: "Vimeo", kind: "video", title: "Vimeo video" } : null;
  }
  if (host === "loom.com" && (parts[0] === "share" || parts[0] === "embed")) {
    const id = safeId(parts[1]);
    return id ? { src: `https://www.loom.com/embed/${id}`, provider: "Loom", kind: "video", title: "Loom recording" } : null;
  }
  if (host === "dailymotion.com" || host === "dai.ly") {
    const id = safeId(host === "dai.ly" ? parts[0] : parts[parts[0] === "embed" ? 2 : 1]);
    return id ? { src: `https://www.dailymotion.com/embed/video/${id}`, provider: "Dailymotion", kind: "video", title: "Dailymotion video" } : null;
  }
  if (host === "open.spotify.com") {
    const type = parts[0] ?? "";
    const id = safeId(parts[1]);
    if (!id || !["track", "album", "playlist", "episode", "show", "artist"].includes(type)) return null;
    return { src: `https://open.spotify.com/embed/${type}/${id}`, provider: "Spotify", kind: "audio", height: type === "track" || type === "episode" ? 152 : 352, title: "Spotify player" };
  }
  if (host === "soundcloud.com") {
    return {
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.toString())}&hide_related=true&show_comments=false&show_teaser=false`,
      provider: "SoundCloud",
      kind: "audio",
      height: 166,
      title: "SoundCloud player",
    };
  }
  return null;
}

/** Only http(s) and site-relative URLs (not protocol-relative "//host"). */
export function safeUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (/^https?:\/\/\S+$/i.test(url)) return url;
  return null;
}
