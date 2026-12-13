/**
 * Live streaming (member side).
 * Contract: worldwecare.com/docs/features/messaging-live.md → "Live Streaming → …".
 * `/api/mediamtx/auth` is server-to-server and never called from the app.
 */
import { api, isApiError } from "@/lib/api";
import { msg } from "@/lib/i18n";
import type { MessagingLive as L } from "@/types/api-types";

const e = encodeURIComponent;

/** Spec limits (live-streams.ts / live-comments.ts). */
export const LIVE_TITLE_MAX = 200;
export const LIVE_SUMMARY_MAX = 400;
export const LIVE_COMMENT_MAX = 500;
/** Page size for the first chat load (server clamps 10–100). */
export const LIVE_COMMENTS_PAGE = 50;
/** Confirm go-live: up to 6 polls, 1.2 s apart. */
export const CONFIRM_ATTEMPTS = 6;
export const CONFIRM_DELAY_MS = 1200;

/** Shown when the confirm loop never sees video and the server gave no `problem`. */
export const NO_VIDEO_MESSAGE = msg(
  "mobile.live.noVideo",
  "Your camera is on, but your video didn't reach the live server. Check your internet connection and try again. If it keeps happening, the live server may be down — please let us know.",
);

export const liveApi = {
  /** GET /api/user/live — PUBLIC + LIVE only, max 30, plus categories and blockedReason. */
  browse: (q: L.LiveBrowseQuery, signal?: AbortSignal) => api.get<L.LiveBrowseResponse>("/api/user/live", { ...q }, signal),
  categories: () => api.get<L.LiveCategoriesResponse>("/api/user/live/categories"),
  create: (b: L.LiveCreateRequest) => api.post<L.LiveCreateResponse>("/api/user/live", b),
  mine: () => api.get<L.LiveMineResponse>("/api/user/live/mine"),
  watch: (slug: string) => api.get<L.LiveWatchResponse>(`/api/user/live/${e(slug)}`),
  /** Publish ticket (grant token + WHIP/HLS URLs). Re-mints the token every call. */
  start: (slug: string) => api.post<L.LiveBroadcastTicket>(`/api/user/live/${e(slug)}/start`),
  confirm: (slug: string) => api.post<L.LiveConfirmResponse>(`/api/user/live/${e(slug)}/live`),
  recording: (slug: string, wanted: boolean) => api.post<L.LiveRecordingResponse>(`/api/user/live/${e(slug)}/recording`, { wanted } satisfies L.LiveRecordingRequest),
  end: (slug: string) => api.post<L.LiveEndResponse>(`/api/user/live/${e(slug)}/end`),
  viewers: (slug: string) => api.get<L.LiveViewersResponse>(`/api/user/live/${e(slug)}/viewers`),
  /** Signed MP4 links to the recorded segments (ENDED streams; the owner any time). */
  recordings: (slug: string) => api.get<L.LiveRecordingsResponse>(`/api/user/live/${e(slug)}/recordings`),
  comments: (slug: string, q: L.LiveCommentsQuery, signal?: AbortSignal) => api.get<L.LiveCommentsResponse>(`/api/user/live/${e(slug)}/comments`, { ...q }, signal),
  postComment: (slug: string, body: string) => api.post<L.LivePostCommentResponse>(`/api/user/live/${e(slug)}/comments`, { body } satisfies L.LivePostCommentRequest),
  removeComment: (slug: string, id: string) => api.delete<L.ChatOk>(`/api/user/live/${e(slug)}/comments/${e(id)}`),
};

/**
 * The verified badge by a stream's owner: a first responder wins over an
 * organisation; null when the owner is neither (teachers get no badge here).
 */
export function ownerBadgeKind(s: Pick<L.LiveStreamCard, "ownerVerified">): "RESPONDER" | "ORGANIZATION" | null {
  if (s.ownerVerified.includes("RESPONDER")) return "RESPONDER";
  if (s.ownerVerified.includes("ORGANIZATION")) return "ORGANIZATION";
  return null;
}

/**
 * Whether the server takes donations for this stream: a category marked
 * `donationsVerifiedOnly` refuses them unless the owner is a verified
 * responder or organisation (live-streams.ts / donations.ts).
 */
/** Same rule as the server: a team broadcast (no owner) always takes donations. */
export const donationsOpen = (s: Pick<L.LiveStreamCard, "ownerVerified" | "category" | "ownerUserId">): boolean =>
  !s.category?.donationsVerifiedOnly || !s.ownerUserId || ownerBadgeKind(s) !== null;

/** SSE path for the live chat (`event: comments`, data = LiveComment[]). */
export const liveCommentsStreamPath = (slug: string) => `/api/user/live/${e(slug)}/comments/stream`;

/** Website paths (share links, "open on the web"). */
export const liveWebPath = (slug: string) => `/live/${slug}`;
export const broadcastWebPath = (slug: string) => `/live/${slug}/broadcast`;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * After the WHIP answer: ask the server (up to 6×, 1.2 s apart) whether
 * MediaMTX sees playable video. Keeps the latest `problem`. A 400
 * "unreachable" is transient and retried; any other error is final.
 */
export async function confirmGoLive(slug: string, attempts = CONFIRM_ATTEMPTS): Promise<{ live: boolean; problem?: string }> {
  let problem: string | undefined;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const r = await liveApi.confirm(slug);
      if (r.live) return { live: true };
      if (r.problem) problem = r.problem;
    } catch (err) {
      const transient = !isApiError(err) || err.status === 0 || err.message === "unreachable";
      if (!transient) throw err;
    }
    if (i < attempts - 1) await wait(CONFIRM_DELAY_MS);
  }
  return { live: false, problem };
}
