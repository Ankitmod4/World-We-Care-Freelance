/**
 * Articles, Video Library, Events, Petitions & Campaigns.
 * Contract: worldwecare.com/docs/features/content.md (+ the app detail/"mine"
 * endpoints added for mobile, typed at the end of the Content namespace).
 */
import { api } from "@/lib/api";
import type { Content as C } from "@/types/api-types";

const e = encodeURIComponent;

export const ARTICLES_PAGE = 12;
export const CLIPS_PAGE = 24;
export const EVENTS_PAGE = 12;
export const PETITIONS_PAGE = 20;
export const CAMPAIGNS_PAGE = 20;

export const articlesApi = {
  /** Every category as a tile (empty ones too). */
  categoryTiles: () => api.get<C.ArticleCategoryTilesResponse>("/api/public/article-categories"),
  list: (q: C.ArticlesListQuery, signal?: AbortSignal) => api.get<C.ArticlesListResponse>("/api/user/articles", { perPage: ARTICLES_PAGE, ...q }, signal),
  detail: (slug: string) => api.get<C.ArticleDetailResponse>(`/api/user/articles/${e(slug)}`),
  like: (id: string, type?: C.ContentReactionType) => api.post<C.ArticleLikeResponse>(`/api/user/articles/${e(id)}/like`, type ? { type } : {}),
  save: (id: string) => api.post<C.ArticleSaveResponse>(`/api/user/articles/${e(id)}/save`),
  comments: (id: string) => api.get<C.ArticleCommentsResponse>(`/api/user/articles/${e(id)}/comments`),
  comment: (id: string, b: C.CreateArticleCommentRequest) => api.post<C.CreateArticleCommentResponse>(`/api/user/articles/${e(id)}/comments`, b),
  deleteComment: (commentId: string) => api.delete<C.ArticleCommentDeleteResponse>(`/api/user/articles/comments/${e(commentId)}`),
  likeComment: (commentId: string, type?: C.ContentReactionType) => api.post<C.ArticleCommentLikeResponse>(`/api/user/articles/comments/${e(commentId)}/like`, type ? { type } : {}),
  /** 404 removed/unknown, 400 own comment; { duplicate: true } when already reported. */
  reportComment: (commentId: string, b: C.CommentReportRequest) => api.post<C.CommentReportResponse>(`/api/user/articles/comments/${e(commentId)}/report`, b),
};

export const libraryApi = {
  themes: () => api.get<C.LibraryThemesResponse>("/api/user/library"),
  theme: (slug: string) => api.get<C.LibraryThemeDetailResponse>(`/api/user/library/${e(slug)}`),
  clips: (themeId: string, page: number, signal?: AbortSignal) => api.get<C.LibraryClipsResponse>("/api/user/library", { scope: "clips", themeId, page, perPage: CLIPS_PAGE }, signal),
  following: (page: number, signal?: AbortSignal) => api.get<C.LibraryClipsResponse>("/api/user/library", { scope: "following", page, perPage: CLIPS_PAGE }, signal),
  clipPage: (clipId: string, themeSlug: string) => api.get<C.ClipPageResponse>(`/api/user/library/clips/${e(clipId)}`, { theme: themeSlug }),
  follow: (themeId: string) => api.post<C.LibraryFollowResponse>(`/api/user/library/${e(themeId)}/follow`),
  like: (clipId: string, type?: C.ContentReactionType) => api.post<C.ClipLikeResponse>(`/api/user/clips/${e(clipId)}/like`, type ? { type } : {}),
  save: (clipId: string) => api.post<C.ClipSaveResponse>(`/api/user/clips/${e(clipId)}/save`),
  comments: (clipId: string) => api.get<C.ClipCommentsResponse>(`/api/user/library/clips/${e(clipId)}/comments`),
  comment: (clipId: string, b: C.CreateClipCommentRequest) => api.post<C.CreateClipCommentResponse>(`/api/user/library/clips/${e(clipId)}/comments`, b),
  deleteComment: (commentId: string) => api.delete<C.ClipCommentDeleteResponse>(`/api/user/library/comments/${e(commentId)}`),
  likeComment: (commentId: string, type?: C.ContentReactionType) => api.post<C.ClipCommentLikeResponse>(`/api/user/library/comments/${e(commentId)}/like`, type ? { type } : {}),
  /** 404 removed/unknown, 400 own comment; { duplicate: true } when already reported. */
  reportComment: (commentId: string, b: C.CommentReportRequest) => api.post<C.CommentReportResponse>(`/api/user/library/comments/${e(commentId)}/report`, b),
};

export const eventsApi = {
  categories: (countryId?: string) => api.get<C.EventCategoriesResponse>("/api/public/event-categories", countryId ? { countryId } : undefined),
  list: (q: C.EventsListQuery, signal?: AbortSignal) => api.get<C.EventsListResponse>("/api/user/events", { perPage: EVENTS_PAGE, ...q }, signal),
  detail: (slug: string) => api.get<C.EventDetailResponse>(`/api/user/events/${e(slug)}`),
  mine: () => api.get<C.MyEventsResponse>("/api/user/events/mine"),
  create: (b: C.CreateEventRequest) => api.post<C.CreateEventResponse>("/api/user/events", b),
  rsvp: (id: string, going: boolean) => api.post<C.EventRsvpResponse>(`/api/user/events/${e(id)}/rsvp`, { going } satisfies C.EventRsvpRequest),
};

export const petitionsApi = {
  categories: (countryId?: string) => api.get<C.PetitionCategoriesResponse>("/api/public/petition-categories", countryId ? { countryId } : undefined),
  list: (q: C.PetitionsListQuery, signal?: AbortSignal) => api.get<C.PetitionsListResponse>("/api/user/petitions", { take: PETITIONS_PAGE, ...q }, signal),
  detail: (slug: string) => api.get<C.PetitionDetailResponse>(`/api/user/petitions/${e(slug)}`),
  mine: () => api.get<C.MyPetitionsResponse>("/api/user/petitions/mine"),
  create: (b: C.CreatePetitionRequest) => api.post<C.CreatePetitionResponse>("/api/user/petitions", b),
  close: (slug: string) => api.delete<C.PetitionCloseResponse>(`/api/user/petitions/${e(slug)}`),
  sign: (slug: string, b: C.SignPetitionRequest) => api.post<C.SignPetitionResponse>(`/api/user/petitions/${e(slug)}/sign`, b),
  react: (slug: string, type?: C.ContentReactionType) => api.post<C.PetitionReactResponse>(`/api/user/petitions/${e(slug)}/react`, type ? { type } : {}),
};

export const campaignsApi = {
  categories: (countryId?: string) => api.get<C.CampaignCategoriesResponse>("/api/public/campaign-categories", countryId ? { countryId } : undefined),
  list: (q: C.CampaignsListQuery, signal?: AbortSignal) => api.get<C.CampaignsListResponse>("/api/user/campaigns", { take: CAMPAIGNS_PAGE, ...q }, signal),
  detail: (slug: string) => api.get<C.CampaignDetailResponse>(`/api/user/campaigns/${e(slug)}`),
  mine: () => api.get<C.MyCampaignsResponse>("/api/user/campaigns/mine"),
  create: (b: C.CreateCampaignRequest) => api.post<C.CreateCampaignResponse>("/api/user/campaigns", b),
  /** A group's mission: say you're coming to help (true) or take it back. */
  respond: (slug: string, want: boolean) =>
    want ? api.post<C.MissionRespondResponse>(`/api/user/campaigns/${e(slug)}/respond`) : api.delete<C.MissionRespondResponse>(`/api/user/campaigns/${e(slug)}/respond`),
  support: (id: string, supporting: boolean) => api.post<C.CampaignSupportResponse>(`/api/user/campaigns/${e(id)}/support`, { supporting } satisfies C.CampaignSupportRequest),
};

export const sharedCategoriesApi = {
  /** GET /api/public/categories?kind=gratitude — used by the gratitude composer. */
  gratitude: () => api.get<C.PublicCategoriesResponse>("/api/public/categories", { kind: "gratitude" }),
};
