/**
 * Community feed endpoints. Contract: worldwecare.com/docs/features/feed.md
 */
import { api, request } from "@/lib/api";
import type { Feed } from "@/types/api-types";

export const FEED_PAGE_SIZE = 20; // server clamps to 5–50
export const COMMENTS_PAGE_SIZE = 20;

export const feedApi = {
  /** GET /api/user/posts/feed: cursor-paginated, newest first. Sign-in optional. */
  list: (params: Feed.FeedListQuery, signal?: AbortSignal) =>
    api.get<Feed.FeedPage>("/api/user/posts/feed", { limit: FEED_PAGE_SIZE, ...params }, signal),

  /** POST /api/user/posts: body may be "" when images or a READY video are attached. */
  create: (body: Feed.FeedCreatePostRequest) => api.post<Feed.FeedCreatePostResponse>("/api/user/posts", body),

  /** DELETE /api/user/posts/[id]: author only. */
  remove: (postId: string) => api.delete<Feed.FeedOkResponse>(`/api/user/posts/${postId}`),

  /** Same type as current removes it; a different type switches; omitted = LIKE. */
  react: (postId: string, type: Feed.FeedReactionType) =>
    api.post<Feed.FeedPostReactionResponse>(`/api/user/posts/${postId}/like`, { type }),

  /** Toggle. */
  save: (postId: string) => api.post<Feed.FeedSaveResponse>(`/api/user/posts/${postId}/save`),

  report: (postId: string, body: Feed.FeedReportRequest) =>
    api.post<Feed.FeedReportResponse>(`/api/user/posts/${postId}/report`, body),

  /* ── comments ── */
  comments: (postId: string, cursor: string | undefined, signal?: AbortSignal) =>
    api.get<Feed.FeedCommentPage>(`/api/user/posts/${postId}/comments`, { cursor, limit: COMMENTS_PAGE_SIZE }, signal),

  addComment: (postId: string, body: Feed.FeedCreateCommentRequest) =>
    api.post<Feed.FeedCreateCommentResponse>(`/api/user/posts/${postId}/comments`, body),

  removeComment: (commentId: string) => api.delete<Feed.FeedOkResponse>(`/api/user/posts/comments/${commentId}`),

  /** NB: comment reaction responses have no `ok` key. */
  reactComment: (commentId: string, type: Feed.FeedReactionType) =>
    api.post<Feed.FeedCommentReactionResponse>(`/api/user/posts/comments/${commentId}/like`, { type }),

  reportComment: (commentId: string, body: Feed.FeedReportRequest) =>
    api.post<Feed.FeedReportResponse>(`/api/user/posts/comments/${commentId}/report`, body),

  /* ── social (account module, used from the post menu) ── */
  /** POST /api/user/block {userId}: one-directional; their posts disappear from your feed. */
  block: (userId: string) => api.post<{ ok: true }>("/api/user/block", { userId }),

  /* ── uploads ── */
  /**
   * POST /api/user/upload (multipart, field `file`). HEIC is refused by the
   * server, so the picker is asked for JPEG (see use-compose).
   */
  uploadImage: async (asset: { uri: string; name: string; type: string }) => {
    const form = new FormData();
    // React Native's FormData accepts { uri, name, type } for files.
    form.append("file", asset as unknown as Blob);
    const res = await request<Feed.FeedImageUploadResponse>("/api/user/upload", { method: "POST", body: form });
    if (!res.ok) throw new Error(res.error);
    return res.url;
  },

  videoLimits: () => api.get<Feed.FeedVideoLimitsResponse>("/api/user/upload/video"),
  videoStatus: (id: string) => api.get<Feed.FeedVideoStatusResponse>(`/api/user/upload/video/${id}`),
  discardVideo: (id: string) => api.delete<Feed.FeedOkResponse>(`/api/user/upload/video/${id}`),
};
