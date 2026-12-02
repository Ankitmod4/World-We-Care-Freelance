import { env } from "@/config/env";

/** The backend returns uploads as site-relative paths ("/uploads/..."). */
export function mediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${env.apiUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * The 480 px `-thumb` variant of an uploaded image (platform.md § G.2), or
 * null when there is none (not an upload, or SVG/GIF/ICO/AVIF, which are
 * never resized). Mirrors the server's `thumbUrlFor` (src/lib/image-urls.ts):
 * ALWAYS `.webp`, whatever the source was.
 *
 * Optimistic: images uploaded before the resizer may have no thumbnail yet,
 * so an <Image> using it must fall back to the full URL on error.
 */
export function thumbUrlFor(url: string | null | undefined): string | null {
  if (!url || !url.includes("/uploads/")) return null;
  const cut = url.search(/[?#]/);
  const clean = cut === -1 ? url : url.slice(0, cut);
  const dot = clean.lastIndexOf(".");
  if (dot <= clean.lastIndexOf("/")) return null;
  const ext = clean.slice(dot).toLowerCase();
  if ([".svg", ".gif", ".ico", ".avif"].includes(ext)) return null;
  const base = clean.slice(0, dot);
  if (base.endsWith("-thumb")) return clean;
  return `${base}-thumb.webp`;
}

/** Absolute thumbnail URL for list rows and grids, falling back to the full image. */
export function mediaThumbUrl(path: string | null | undefined): string | undefined {
  return mediaUrl(thumbUrlFor(path) ?? path);
}
