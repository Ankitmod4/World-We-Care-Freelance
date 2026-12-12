/**
 * Confession Wall: the member's side. Contract: the Confessions namespace in
 * @/types/api-types. Rules: worldwecare.com/src/lib/confessions.ts,
 * confession-comments.ts, confession-reports.ts.
 *
 *   GET    /api/user/confessions?cursor=&category=<slug>&q=&sort=&mine=1 → ListResponse (+ wall)
 *   POST   /api/user/confessions                         → 201 ItemResponse (APPROVED or PENDING)
 *   GET    /api/user/confessions/[id]                    → ItemResponse (live, or your own)
 *   PATCH  /api/user/confessions/[id]                    → ItemResponse (text / category, own)
 *   DELETE /api/user/confessions/[id]                    → { ok }
 *   POST   /api/user/confessions/[id]/react              → ReactResponse
 *   POST   /api/user/confessions/[id]/report             → ReportResponse
 *   GET    /api/user/confessions/[id]/comments           → CommentsResponse (flat, oldest first)
 *   POST   /api/user/confessions/[id]/comments           → 201 AddCommentResponse
 *   DELETE /api/user/confessions/comments/[commentId]    → { commentCount }
 *   POST   /api/user/confessions/comments/[commentId]/react  → CommentReactResponse
 *   POST   /api/user/confessions/comments/[commentId]/report → ReportResponse
 *   GET    /api/public/confession-categories             → { categories: CategoryTile[] }
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Confessions as Cf, Reaction } from "@/types/api-types";

const e = encodeURIComponent;

/** Wall filters. Empty strings mean "no filter". */
export interface ConfessionFilters {
  category: string;
  q: string;
  sort: Cf.Sort;
  mine: boolean;
}

/** Query keys for the module. ["confessions"] refreshes everything. */
export const confessionKeys = {
  all: ["confessions"] as const,
  lists: ["confessions", "list"] as const,
  list: (f: ConfessionFilters) => ["confessions", "list", f.category, f.q, f.sort, f.mine] as const,
  item: (id: string) => ["confessions", "item", id] as const,
  comments: (id: string) => ["confessions", "comments", id] as const,
  categories: ["confessions", "categories"] as const,
  /** { canPost, requireApproval } from the latest wall page. */
  wall: ["confessions", "wall"] as const,
};

export const confessionApi = {
  list: (f: Partial<ConfessionFilters> & { cursor?: string }, signal?: AbortSignal) =>
    api.get<Cf.ListResponse>(
      "/api/user/confessions",
      { cursor: f.cursor, category: f.category || undefined, q: f.q || undefined, sort: f.sort && f.sort !== "new" ? f.sort : undefined, mine: f.mine ? "1" : undefined },
      signal,
    ),
  get: (id: string) => api.get<Cf.ItemResponse>(`/api/user/confessions/${e(id)}`),
  create: (b: Cf.CreateRequest) => api.post<Cf.ItemResponse>("/api/user/confessions", b),
  update: (id: string, b: Cf.UpdateRequest) => api.patch<Cf.ItemResponse>(`/api/user/confessions/${e(id)}`, b),
  remove: (id: string) => api.delete<{ ok: true }>(`/api/user/confessions/${e(id)}`),
  react: (id: string, type?: Reaction) => api.post<Cf.ReactResponse>(`/api/user/confessions/${e(id)}/react`, type ? { type } : {}),
  report: (id: string, b: Cf.ReportRequest) => api.post<Cf.ReportResponse>(`/api/user/confessions/${e(id)}/report`, b),
  comments: (id: string) => api.get<Cf.CommentsResponse>(`/api/user/confessions/${e(id)}/comments`),
  comment: (id: string, b: Cf.AddCommentRequest) => api.post<Cf.AddCommentResponse>(`/api/user/confessions/${e(id)}/comments`, b),
  removeComment: (commentId: string) => api.delete<{ commentCount: number }>(`/api/user/confessions/comments/${e(commentId)}`),
  reactComment: (commentId: string, type?: Reaction) => api.post<Cf.CommentReactResponse>(`/api/user/confessions/comments/${e(commentId)}/react`, type ? { type } : {}),
  reportComment: (commentId: string, b: Cf.ReportRequest) => api.post<Cf.ReportResponse>(`/api/user/confessions/comments/${e(commentId)}/report`, b),
  categories: () => api.get<{ categories: Cf.CategoryTile[] }>("/api/public/confession-categories"),
};

/* ── cache ─────────────────────────────────────────────────── */

/** Applies a patch to a confession everywhere it is cached (every wall list + its detail). */
export function patchConfession(qc: QueryClient, id: string, patch: Partial<Cf.Item>) {
  qc.setQueriesData<InfiniteData<Cf.ListResponse>>({ queryKey: confessionKeys.lists }, (d) =>
    d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) })) } : d,
  );
  qc.setQueryData<Cf.Item>(confessionKeys.item(id), (it) => (it ? { ...it, ...patch } : it));
}

/** Removes a confession from every cached list and drops its detail. */
export function dropConfession(qc: QueryClient, id: string) {
  qc.setQueriesData<InfiniteData<Cf.ListResponse>>({ queryKey: confessionKeys.lists }, (d) =>
    d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.filter((it) => it.id !== id) })) } : d,
  );
  qc.removeQueries({ queryKey: confessionKeys.item(id) });
  qc.removeQueries({ queryKey: confessionKeys.comments(id) });
}

/* ── hooks ─────────────────────────────────────────────────── */

const HOUR = 60 * 60_000;

/** The wall, 20 per cursor page. Also keeps confessionKeys.wall fresh. */
export function useConfessions(f: ConfessionFilters) {
  const qc = useQueryClient();
  const q = useInfiniteQuery({
    queryKey: confessionKeys.list(f),
    queryFn: async ({ pageParam, signal }) => {
      const page = await confessionApi.list({ ...f, cursor: pageParam }, signal);
      qc.setQueryData(confessionKeys.wall, page.wall);
      return page;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [], wall: q.data?.pages[0]?.wall };
}

/**
 * Can this member post and comment, and does every confession wait for a
 * moderator? Read from the wall's last page; fetched (one page of your own)
 * when a screen is opened directly, e.g. from a notification.
 */
export const useConfessionWall = () =>
  useQuery({ queryKey: confessionKeys.wall, queryFn: async () => (await confessionApi.list({ mine: true })).wall, staleTime: 60_000 });

export const useConfession = (id: string) => useQuery({ queryKey: confessionKeys.item(id), queryFn: async () => (await confessionApi.get(id)).item, enabled: !!id });

export const useConfessionComments = (id: string) =>
  useQuery({ queryKey: confessionKeys.comments(id), queryFn: async () => (await confessionApi.comments(id)).comments, enabled: !!id });

/** Active categories with their live counts (empty ones included). */
export const useConfessionCategories = () => useQuery({ queryKey: confessionKeys.categories, queryFn: async () => (await confessionApi.categories()).categories, staleTime: HOUR });

/** Post a confession. The new item goes into the cache; the lists refetch. */
export function useCreateConfession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Cf.CreateRequest) => confessionApi.create(b),
    onSuccess: ({ item }) => {
      qc.setQueryData(confessionKeys.item(item.id), item);
      void qc.invalidateQueries({ queryKey: confessionKeys.lists });
      void qc.invalidateQueries({ queryKey: confessionKeys.categories });
    },
  });
}

/** Change your own confession's text or category. */
export function useUpdateConfession(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: Cf.UpdateRequest) => confessionApi.update(id, b),
    onSuccess: ({ item }) => {
      qc.setQueryData(confessionKeys.item(id), item);
      patchConfession(qc, id, item);
      void qc.invalidateQueries({ queryKey: confessionKeys.lists });
    },
  });
}

/** Delete your own confession (its reactions and comments go too). */
export function useDeleteConfession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => confessionApi.remove(id),
    onSuccess: (_r, id) => {
      dropConfession(qc, id);
      void qc.invalidateQueries({ queryKey: confessionKeys.lists });
      void qc.invalidateQueries({ queryKey: confessionKeys.categories });
    },
  });
}
