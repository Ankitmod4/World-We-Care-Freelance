/**
 * Reposts. The API has no repost record yet, so a repost is an ordinary post
 * whose last line is the link to the original (`https://<site>/post/<id>`),
 * with the reposter's thoughts above it. That reads fine on the website (a
 * link to the post), and the app draws it as "reposted" with the original
 * post embedded under the thoughts instead of a link card.
 */
import { env } from "@/config/env";
import { appRouteFor } from "@/lib/utils/web-path";

/** Public link to a post on the website. */
export const postUrl = (id: string) => `${env.apiUrl}/post/${encodeURIComponent(id)}`;

/** The body to send for a repost (thoughts optional). */
export const repostBody = (id: string, thoughts: string) => (thoughts.trim() ? `${thoughts.trim()}\n${postUrl(id)}` : postUrl(id));

/**
 * If the body ends with a link to one of our posts, the original's id and the
 * text before the link; otherwise null.
 */
export function splitRepost(body: string): { id: string; text: string } | null {
  const m = body.match(/(?:^|\n)[ \t]*(https?:\/\/\S+)\s*$/);
  if (!m?.[1]) return null;
  const route = appRouteFor(m[1]);
  const id = typeof route === "string" ? route.match(/^\/post\/([^/?#]+)$/)?.[1] : undefined;
  if (!id) return null;
  return { id: decodeURIComponent(id), text: body.slice(0, m.index ?? 0).trimEnd() };
}
