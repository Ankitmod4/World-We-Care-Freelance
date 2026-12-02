/**
 * Community feed + gratitude wall + utilities. Contract: worldwecare.com/docs/features/feed.md
 * (+ app endpoints: GET /api/user/posts/[id], GET /api/user/gratitude/[id],
 *  GET /api/public/gratitude-categories, GET /api/public/locales).
 */
import { api, request } from "@/lib/api";
import type { Feed as F } from "@/types/api-types";

export const FEED_PAGE_SIZE = 20; // server clamps to 5–50
export const COMMENTS_PAGE_SIZE = 20;
const e = encodeURIComponent;

export const feedApi = {
  /** GET /api/user/posts/feed: cursor-paginated, newest first. */
  list: (params: F.FeedListQuery, signal?: AbortSignal) => api.get<F.FeedPage>("/api/user/posts/feed", { limit: FEED_PAGE_SIZE, ...params }, signal),
  detail: (id: string) => api.get<F.FeedPostDetailResponse>(`/api/user/posts/${e(id)}`),
  create: (b: F.FeedCreatePostRequest) => api.post<F.FeedCreatePostResponse>("/api/user/posts", b),
  remove: (id: string) => api.delete<F.FeedOkResponse>(`/api/user/posts/${e(id)}`),
  /** PATCH /api/user/posts/[id]: author edits the text (images/video unchanged). */
  edit: (id: string, b: F.FeedEditPostRequest) => api.patch<F.FeedEditPostResponse>(`/api/user/posts/${e(id)}`, b),
  react: (id: string, type?: F.FeedReactionType) => api.post<F.FeedPostReactionResponse>(`/api/user/posts/${e(id)}/like`, type ? { type } : {}),
  save: (id: string) => api.post<F.FeedSaveResponse>(`/api/user/posts/${e(id)}/save`),
  report: (id: string, b: F.FeedReportRequest) => api.post<F.FeedReportResponse>(`/api/user/posts/${e(id)}/report`, b),
  comments: (id: string, cursor?: string, signal?: AbortSignal) => api.get<F.FeedCommentPage>(`/api/user/posts/${e(id)}/comments`, { cursor, limit: COMMENTS_PAGE_SIZE }, signal),
  comment: (id: string, b: F.FeedCreateCommentRequest) => api.post<F.FeedCreateCommentResponse>(`/api/user/posts/${e(id)}/comments`, b),
  removeComment: (commentId: string) => api.delete<F.FeedOkResponse>(`/api/user/posts/comments/${e(commentId)}`),
  /** PATCH /api/user/posts/comments/[id]: author edits their comment (1–2000 chars). */
  editComment: (commentId: string, b: F.FeedEditCommentRequest) => api.patch<F.FeedEditCommentResponse>(`/api/user/posts/comments/${e(commentId)}`, b),
  reactComment: (commentId: string, type?: F.FeedReactionType) => api.post<F.FeedCommentReactionResponse>(`/api/user/posts/comments/${e(commentId)}/like`, type ? { type } : {}),
  reportComment: (commentId: string, b: F.FeedReportRequest) => api.post<F.FeedReportResponse>(`/api/user/posts/comments/${e(commentId)}/report`, b),
};

export const gratitudeApi = {
  list: (q: F.FeedGratitudeListQuery, signal?: AbortSignal) => api.get<F.FeedGratitudePage>("/api/user/gratitude", { ...q }, signal),
  detail: (id: string) => api.get<F.FeedGratitudeDetailResponse>(`/api/user/gratitude/${e(id)}`),
  create: (b: F.FeedCreateGratitudeRequest) => api.post<F.FeedCreateGratitudeResponse>("/api/user/gratitude", b),
  remove: (id: string) => api.delete<F.FeedOkResponse>(`/api/user/gratitude/${e(id)}`),
  heart: (id: string, type?: F.FeedReactionType) => api.post<F.FeedGratitudeHeartResponse>(`/api/user/gratitude/${e(id)}/heart`, type ? { type } : {}),
  comments: (id: string) => api.get<F.FeedGratitudeCommentsResponse>(`/api/user/gratitude/${e(id)}/comments`),
  comment: (id: string, b: F.FeedCreateGratitudeCommentRequest) => api.post<F.FeedCreateGratitudeCommentResponse>(`/api/user/gratitude/${e(id)}/comments`, b),
  removeComment: (commentId: string) => api.delete<F.FeedDeleteGratitudeCommentResponse>(`/api/user/gratitude/comments/${e(commentId)}`),
  reactComment: (commentId: string, type?: F.FeedReactionType) => api.post<F.FeedCommentReactionResponse>(`/api/user/gratitude/comments/${e(commentId)}/like`, type ? { type } : {}),
  /** 404 unknown, 400 own comment; { duplicate: true } when already reported. */
  reportComment: (commentId: string, b: F.FeedGratitudeCommentReportRequest) => api.post<F.FeedGratitudeCommentReportResponse>(`/api/user/gratitude/comments/${e(commentId)}/report`, b),
  categories: () => api.get<F.FeedGratitudeCategoriesResponse>("/api/public/categories", { kind: "gratitude" }),
  categoryTiles: () => api.get<F.FeedGratitudeCategoryTilesResponse>("/api/public/gratitude-categories"),
};

export const utilsApi = {
  linkPreview: (url: string) => api.get<F.FeedLinkPreviewResponse>("/api/user/link-preview", { url }),
  locales: () => api.get<F.FeedLocalesResponse>("/api/public/locales"),
  /** Translate by reference into `locale` (must be an enabled language). Max 60 refs. */
  translate: (refs: F.FeedContentRef[], locale: string) =>
    request<F.FeedTranslateResponse>("/api/user/translate-content", { method: "POST", body: { refs: refs.slice(0, 60) }, headers: { "x-wwc-locale": locale } }),
};
