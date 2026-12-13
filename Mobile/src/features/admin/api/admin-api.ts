/**
 * Admin console API. Contract: worldwecare.com/docs/features/admin-content.md
 * (plus admin login/logout from admin-core.md).
 * Every call uses the separate admin cookie `wwc-admin-session`; a 401 here
 * never signs the member out (see lib/api/client.ts).
 */
import { api } from "@/lib/api";
import { msg, type Msg } from "@/lib/i18n";
import type { AdminContent as AC, AdminCore, Confessions, Education, MessagingLive as ML } from "@/types/api-types";

type Ok = { ok: true };
const id$ = (id: string) => encodeURIComponent(id);

export const adminAuthApi = {
  login: (body: AdminCore.AdminLoginRequest) => api.post<AdminCore.AdminLoginResponse>("/api/admin/auth/login", body),
  logout: () => api.post<Ok>("/api/admin/auth/logout"),
};

/* ── Articles ── */
export const articlesAdmin = {
  list: (q: AC.AdminArticleListQuery) => api.get<AC.AdminArticleListResponse>("/api/admin/articles", { ...q }),
  get: (id: string) => api.get<AC.AdminArticleResponse>(`/api/admin/articles/${id$(id)}`),
  create: (b: AC.AdminCreateArticleRequest) => api.post<AC.AdminCreateArticleResponse>("/api/admin/articles", b),
  update: (id: string, b: AC.AdminUpdateArticleRequest) => api.patch<Ok>(`/api/admin/articles/${id$(id)}`, b),
  remove: (id: string) => api.delete<Ok>(`/api/admin/articles/${id$(id)}`),
  /** Moderation: every comment on the article, removed ones included (admins see real authors). */
  comments: (id: string) => api.get<AC.AdminArticleCommentsResponse>(`/api/admin/articles/${id$(id)}/comments`),
  commentAction: (commentId: string, b: AC.AdminArticleCommentActionRequest) =>
    api.post<AC.AdminArticleCommentActionResponse>(`/api/admin/article-comments/${id$(commentId)}`, b),
};

/* ── Campaigns ── */
export const campaignsAdmin = {
  /** `UNCATEGORISED` = the backlog of campaigns with no category. */
  list: (status: NonNullable<AC.AdminCampaignListQuery["status"]>) => api.get<AC.AdminCampaignListResponse>("/api/admin/campaigns", { status }),
  get: (id: string) => api.get<AC.AdminCampaignDetailResponse>(`/api/admin/campaigns/${id$(id)}`),
  create: (b: AC.AdminCampaignWriteRequest) => api.post<AC.AdminCampaignSaveResponse>("/api/admin/campaigns", b),
  update: (id: string, b: AC.AdminCampaignUpdateRequest) => api.patch<AC.AdminCampaignSaveResponse>(`/api/admin/campaigns/${id$(id)}`, b),
  /** OWNER/ADMIN only — MODERATOR gets 403. */
  remove: (id: string) => api.delete<Ok>(`/api/admin/campaigns/${id$(id)}`),
  review: (id: string, b: AC.AdminCampaignReviewRequest) => api.post<AC.AdminCampaignReviewResponse>(`/api/admin/campaigns/${id$(id)}/review`, b),
  attachments: (id: string, b: AC.AdminCampaignAttachmentRequest) => api.post<Ok>(`/api/admin/campaigns/${id$(id)}/attachments`, b),
  attachables: (q: string) => api.get<AC.AdminAttachablesResponse>("/api/admin/campaigns/attachables", { q }),
  // Category picker: categoriesAdmin.list("campaign") (admin list, hidden ones included).
};

/* ── Events ── */
export const eventsAdmin = {
  list: (q: AC.AdminEventListQuery) => api.get<AC.AdminEventListResponse>("/api/admin/events", { ...q }),
  get: (id: string) => api.get<AC.AdminEventResponse>(`/api/admin/events/${id$(id)}`),
  create: (b: AC.AdminEventWriteRequest) => api.post<AC.AdminEventCreateResponse>("/api/admin/events", b),
  update: (id: string, b: AC.AdminEventUpdateRequest) => api.patch<Ok>(`/api/admin/events/${id$(id)}`, b),
  remove: (id: string) => api.delete<Ok>(`/api/admin/events/${id$(id)}`),
  review: (id: string, b: AC.AdminEventReviewRequest) => api.post<AC.AdminEventReviewResponse>(`/api/admin/events/${id$(id)}/review`, b),
};

/* ── Petitions ── */
export const petitionsAdmin = {
  list: (q: AC.AdminPetitionListQuery) => api.get<AC.AdminPetitionListResponse>("/api/admin/petitions", { ...q }),
  get: (id: string) => api.get<AC.AdminPetitionResponse>(`/api/admin/petitions/${id$(id)}`),
  remove: (id: string) => api.delete<Ok>(`/api/admin/petitions/${id$(id)}`),
  review: (id: string, b: AC.AdminPetitionReviewRequest) => api.post<AC.AdminPetitionReviewResponse>(`/api/admin/petitions/${id$(id)}/review`, b),
};

/* ── Places ── */
export const placesAdmin = {
  list: (q: AC.AdminPlaceListQuery) => api.get<AC.AdminPlaceListResponse>("/api/admin/places", { ...q }),
  get: (id: string) => api.get<AC.AdminPlaceResponse>(`/api/admin/places/${id$(id)}`),
  create: (b: AC.AdminPlaceWriteRequest) => api.post<AC.AdminPlaceSaveResponse>("/api/admin/places", b),
  update: (id: string, b: AC.AdminPlaceUpdateRequest) => api.patch<AC.AdminPlaceSaveResponse>(`/api/admin/places/${id$(id)}`, b),
  /** OWNER/ADMIN only — MODERATOR gets 403. */
  remove: (id: string) => api.delete<Ok>(`/api/admin/places/${id$(id)}`),
  geocode: (id: string) => api.post<AC.AdminPlaceGeocodeResponse>(`/api/admin/places/${id$(id)}/geocode`),
  review: (id: string, b: AC.AdminPlaceReviewRequest) => api.post<AC.AdminPlaceReviewResponse>(`/api/admin/places/${id$(id)}/review`, b),
  reports: (status: AC.AdminPlaceReportStatus | "ALL") => api.get<AC.AdminPlaceReportsResponse>("/api/admin/places/reports", { status }),
  reportAction: (id: string, b: AC.AdminPlaceReportActionRequest) =>
    api.post<AC.AdminPlaceReportActionResponse>(`/api/admin/places/reports/${id$(id)}`, b),
};

/* ── Geography ── */
export type GeoOption = { id: string; name: string };
export const geographyAdmin = {
  stats: () => api.get<AC.AdminGeographyStats>("/api/admin/geography/stats"),
  options: (level: AC.AdminGeographyOptionsLevel, regionId?: string) =>
    api.get<{ items: GeoOption[] }>("/api/admin/geography/options", { level, regionId }),
  regions: (q?: string) => api.get<AC.AdminRegionsResponse>("/api/admin/geography/regions", { q }),
  createRegion: (b: AC.AdminRegionRequest) => api.post<Ok>("/api/admin/geography/regions", b),
  updateRegion: (id: string, b: AC.AdminRegionUpdateRequest) => api.put<Ok>(`/api/admin/geography/regions/${id$(id)}`, b),
  removeRegion: (id: string) => api.delete<Ok>(`/api/admin/geography/regions/${id$(id)}`),
  subRegions: (q: AC.AdminSubRegionsQuery) => api.get<AC.AdminSubRegionsResponse>("/api/admin/geography/sub-regions", { ...q }),
  createSubRegion: (b: AC.AdminSubRegionRequest) => api.post<Ok>("/api/admin/geography/sub-regions", b),
  updateSubRegion: (id: string, b: AC.AdminSubRegionUpdateRequest) => api.put<Ok>(`/api/admin/geography/sub-regions/${id$(id)}`, b),
  removeSubRegion: (id: string) => api.delete<Ok>(`/api/admin/geography/sub-regions/${id$(id)}`),
  countries: (q: AC.AdminCountriesQuery) => api.get<AC.AdminCountriesResponse>("/api/admin/geography/countries", { ...q }),
  country: (id: string) => api.get<AC.AdminCountryResponse>(`/api/admin/geography/countries/${id$(id)}`),
  createCountry: (b: AC.AdminCountryRequest) => api.post<Ok>("/api/admin/geography/countries", b),
  updateCountry: (id: string, b: AC.AdminCountryUpdateRequest) => api.put<Ok>(`/api/admin/geography/countries/${id$(id)}`, b),
  removeCountry: (id: string) => api.delete<Ok>(`/api/admin/geography/countries/${id$(id)}`),
  states: (q: AC.AdminStatesQuery) => api.get<AC.AdminStatesResponse>("/api/admin/geography/states", { ...q }),
  createState: (b: AC.AdminStateRequest) => api.post<Ok>("/api/admin/geography/states", b),
  updateState: (id: string, b: AC.AdminStateUpdateRequest) => api.put<Ok>(`/api/admin/geography/states/${id$(id)}`, b),
  removeState: (id: string) => api.delete<Ok>(`/api/admin/geography/states/${id$(id)}`),
};

/* ── Gratitude ── */
export const gratitudeAdmin = {
  list: (q: AC.AdminGratitudeQuery) => api.get<AC.AdminGratitudeListResponse>("/api/admin/gratitude", { ...q }),
  moderate: (id: string, b: AC.AdminGratitudeModerateRequest) =>
    api.post<AC.AdminGratitudeModerateResponse>(`/api/admin/gratitude/${id$(id)}`, b),
};

/* ── Town heroes ── */
export const heroesAdmin = {
  list: (q: AC.AdminTownHeroQuery) => api.get<AC.AdminTownHeroListResponse>("/api/admin/town-heroes", { ...q }),
  get: (id: string) => api.get<AC.AdminTownHeroResponse>(`/api/admin/town-heroes/${id$(id)}`),
  review: (id: string, b: AC.AdminTownHeroReviewRequest) => api.post<AC.AdminTownHeroReviewResponse>(`/api/admin/town-heroes/${id$(id)}`, b),
  update: (id: string, b: AC.AdminTownHeroUpdateRequest) => api.patch<Ok>(`/api/admin/town-heroes/${id$(id)}`, b),
  remove: (id: string) => api.delete<Ok>(`/api/admin/town-heroes/${id$(id)}`),
};

/* ── Library ── */
export const libraryAdmin = {
  themes: () => api.get<AC.AdminLibraryThemesResponse>("/api/admin/library"),
  theme: (id: string) => api.get<AC.AdminLibraryThemeResponse>(`/api/admin/library/${id$(id)}`),
  createTheme: (b: AC.AdminLibraryThemeRequest) => api.post<AC.AdminLibraryThemeSaveResponse>("/api/admin/library", b),
  updateTheme: (id: string, b: AC.AdminLibraryThemeUpdateRequest) => api.patch<AC.AdminLibraryThemeSaveResponse>(`/api/admin/library/${id$(id)}`, b),
  /** OWNER/ADMIN only — MODERATOR gets 403. */
  removeTheme: (id: string) => api.delete<Ok>(`/api/admin/library/${id$(id)}`),
  createClip: (b: AC.AdminClipRequest) => api.post<AC.AdminClipCreateResponse>("/api/admin/library/clips", b),
  updateClip: (id: string, b: AC.AdminClipUpdateRequest) => api.patch<AC.AdminClipUpdateResponse>(`/api/admin/library/clips/${id$(id)}`, b),
  removeClip: (id: string) => api.delete<Ok>(`/api/admin/library/clips/${id$(id)}`),
  clipComments: (clipId: string) => api.get<AC.AdminClipCommentsResponse>(`/api/admin/library/clips/${id$(clipId)}/comments`),
  commentAction: (id: string, b: AC.AdminClipCommentActionRequest) =>
    api.post<AC.AdminClipCommentActionResponse>(`/api/admin/library/comments/${id$(id)}`, b),
  /** With themeId: reorders that theme's clips; without: reorders themes. */
  reorder: (b: AC.AdminLibraryReorderRequest) => api.post<Ok>("/api/admin/library/reorder", b),
};

/* ── Daily reflections ── */
export const reflectionsAdmin = {
  list: () => api.get<AC.AdminDailyReflectionsResponse>("/api/admin/daily-reflections"),
  create: (b: AC.AdminDailyReflectionCreateRequest) => api.post<AC.AdminDailyReflectionItemResponse>("/api/admin/daily-reflections", b),
  update: (b: AC.AdminDailyReflectionUpdateRequest) => api.put<AC.AdminDailyReflectionItemResponse>("/api/admin/daily-reflections", b),
  /** DELETE with a JSON body { kind, id }. */
  remove: (b: AC.AdminDailyReflectionDeleteRequest) => api.delete<Ok>("/api/admin/daily-reflections", b),
};

/* ── Taxonomy categories (articles, events, gratitude, town heroes, live, campaigns, petitions, confessions, courses) ── */
export type CategoryKind = "article" | "event" | "gratitude" | "hero" | "live" | "campaign" | "petition" | "confession" | "course";

/** One shape for the five category lists (fields a kind lacks are left undefined). */
export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color?: string | null;
  sortOrder: number;
  isActive?: boolean;
  /** Items in the category (articles / events / entries / heroes / streams). */
  count: number;
  /** Second count where the API has one (upcoming events, public heroes, live streams). */
  secondary?: { label: Msg; value: number };
  /** Live categories only: the Cavalry fields. */
  cavalry?: CavalryCategoryFields;
}

/** Live categories only: Cavalry section, who can go live, safety notice, donation rule, content warning default. */
export interface CavalryCategoryFields {
  /** Null = an ordinary category. */
  section: ML.CavalrySection | null;
  broadcastRule: ML.LiveBroadcastRule;
  safetyNotice: string | null;
  donationsVerifiedOnly: boolean;
  /** New broadcasts start with the content warning ticked. */
  sensitiveDefault: boolean;
}

/** The server limit on a live category's safety notice. */
export const SAFETY_NOTICE_MAX = 1000;
export const CAVALRY_FIELDS_DEFAULT: CavalryCategoryFields = { section: null, broadcastRule: "ANYONE", safetyNotice: null, donationsVerifiedOnly: false, sensitiveDefault: false };

export interface AdminCategoryInput {
  name: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Set for kinds with the `cavalry` feature (live). */
  cavalry?: CavalryCategoryFields;
}

const CATEGORY_PATH: Record<CategoryKind, string> = {
  article: "/api/admin/article-categories",
  event: "/api/admin/event-categories",
  gratitude: "/api/admin/gratitude-categories",
  hero: "/api/admin/town-hero-categories",
  live: "/api/admin/live-categories",
  campaign: "/api/admin/campaign-categories",
  petition: "/api/admin/petition-categories",
  confession: "/api/admin/confession-categories",
  course: "/api/admin/course-categories",
};

/**
 * What each kind supports (from the request types in admin-content.md).
 * `cavalry`: section, who can go live, safety notice and donation rule (live only).
 */
export const CATEGORY_FEATURES: Record<CategoryKind, { color: boolean; active: boolean; cavalry?: boolean }> = {
  article: { color: true, active: false },
  event: { color: true, active: true },
  gratitude: { color: false, active: true },
  hero: { color: true, active: true },
  live: { color: true, active: true, cavalry: true },
  campaign: { color: true, active: true },
  petition: { color: true, active: true },
  // Same rules as gratitude (worldwecare.com/src/lib/post-categories.ts): no colour; hidden on update only.
  confession: { color: false, active: true },
  // worldwecare.com/src/lib/course-categories.ts: colour, and isActive on create and update.
  course: { color: true, active: true },
};

async function listCategories(kind: CategoryKind): Promise<AdminCategoryRow[]> {
  const path = CATEGORY_PATH[kind];
  switch (kind) {
    case "article": {
      const r = await api.get<AC.AdminArticleCategoriesResponse>(path);
      return r.categories.map((c) => ({ ...c, count: c.articleCount }));
    }
    case "event": {
      const r = await api.get<AC.AdminEventCategoriesResponse>(path);
      return r.categories.map((c) => ({ ...c, count: c.eventCount, secondary: { label: msg("mobile.admin.categoriesUpcomingCount", "{count} upcoming"), value: c.upcomingCount } }));
    }
    case "gratitude": {
      const r = await api.get<AC.AdminGratitudeCategoriesResponse>(path);
      return r.categories.map((c) => ({ ...c, count: c.count }));
    }
    case "hero": {
      const r = await api.get<AC.AdminTownHeroCategoriesResponse>(path);
      return r.categories.map((c) => ({ ...c, count: c.heroCount, secondary: { label: msg("mobile.admin.categoriesPublicCount", "{count} public"), value: c.publicCount } }));
    }
    case "live": {
      const r = await api.get<AC.AdminLiveCategoriesResponse>(path);
      return r.categories.map((c) => ({
        ...c,
        count: c.streamCount,
        secondary: { label: msg("mobile.admin.categoriesLiveNowCount", "{count} live now"), value: c.liveCount },
        cavalry: { section: c.section, broadcastRule: c.broadcastRule, safetyNotice: c.safetyNotice, donationsVerifiedOnly: c.donationsVerifiedOnly, sensitiveDefault: c.sensitiveDefault ?? false },
      }));
    }
    case "campaign":
    case "petition": {
      const r = await api.get<AC.AdminCauseCategoriesResponse>(path);
      return r.categories.map((c) => ({ ...c, count: c.itemCount }));
    }
    case "confession": {
      const r = await api.get<{ categories: Confessions.AdminCategory[] }>(path);
      return r.categories;
    }
    case "course": {
      const r = await api.get<Education.AdminCategoriesResponse>(path);
      // `count` is every course filed under it (what blocks a delete); published ones are the second count.
      return r.categories.map((c) => ({
        ...c,
        count: c.totalCourses,
        secondary: { label: msg("mobile.admin.edu.categoriesPublishedCount", "{count} published"), value: c.courseCount },
      }));
    }
  }
}

/** Builds the request body with only the fields this kind accepts. */
function categoryBody(kind: CategoryKind, v: AdminCategoryInput, creating: boolean) {
  const f = CATEGORY_FEATURES[kind];
  const cavalry: Pick<AC.AdminLiveCategoryInput, "section" | "broadcastRule" | "safetyNotice" | "donationsVerifiedOnly" | "sensitiveDefault"> | null =
    f.cavalry && v.cavalry
      ? {
          section: v.cavalry.section,
          broadcastRule: v.cavalry.broadcastRule,
          safetyNotice: v.cavalry.safetyNotice?.trim() || null,
          donationsVerifiedOnly: v.cavalry.donationsVerifiedOnly,
          sensitiveDefault: v.cavalry.sensitiveDefault,
        }
      : null;
  // Town-hero categories take plain strings (no nulls) per their request type.
  const text = (s: string | null) => (kind === "hero" ? (s ?? "") : s);
  return {
    name: v.name,
    description: text(v.description),
    emoji: text(v.emoji),
    ...(f.color ? { color: text(v.color) } : {}),
    sortOrder: v.sortOrder,
    // isActive can only be sent on update for gratitude & hero categories.
    ...(f.active && (!creating || kind === "event" || kind === "live" || kind === "campaign" || kind === "petition" || kind === "course") ? { isActive: v.isActive } : {}),
    ...cavalry,
  };
}

export const categoriesAdmin = {
  list: listCategories,
  create: (kind: CategoryKind, v: AdminCategoryInput) => api.post<unknown>(CATEGORY_PATH[kind], categoryBody(kind, v, true)),
  update: (kind: CategoryKind, id: string, v: AdminCategoryInput) =>
    api.patch<unknown>(`${CATEGORY_PATH[kind]}/${id$(id)}`, categoryBody(kind, v, false)),
  remove: (kind: CategoryKind, id: string) => api.delete<{ ok: true; orphaned?: number }>(`${CATEGORY_PATH[kind]}/${id$(id)}`),
};
