/**
 * Group review and group categories (community.groups).
 * Contract: the AdminGroup* types in AdminContent (@/types/api-types) and
 * worldwecare.com/src/lib/groups-admin.ts.
 *
 * A new group waits here until it's approved. Reject and remove need a
 * reason of MIN_GROUP_REASON+ characters, which the creator reads. The
 * detail call carries only the extra facts (about, team, counts): the row
 * itself comes from the list.
 */
import { api } from "@/lib/api";
import type { AdminContent as AC } from "@/types/api-types";

const id$ = (id: string) => encodeURIComponent(id);

/** Shortest reason the server accepts for reject and remove. */
export const MIN_GROUP_REASON = 10;

/** Which decisions each status allows (the server's ALLOWED). */
export const GROUP_DECISIONS: Record<AC.AdminGroupStatus, readonly AC.AdminGroupDecision[]> = {
  PENDING: ["approve", "reject"],
  APPROVED: ["remove"],
  REJECTED: ["approve"],
  REMOVED: ["restore"],
};

export const groupsAdmin = {
  /** Up to 200 rows, plus the count for every status. */
  list: (q: AC.AdminGroupListQuery) => api.get<AC.AdminGroupListResponse>("/api/admin/groups", { ...q }),
  get: (id: string) => api.get<AC.AdminGroupDetailResponse>(`/api/admin/groups/${id$(id)}`),
  /** 409: someone else decided first. */
  review: (id: string, b: AC.AdminGroupReviewRequest) => api.post<AC.AdminGroupReviewResponse>(`/api/admin/groups/${id$(id)}/review`, b),
  /** Groups waiting for review. */
  count: () => api.get<AC.AdminGroupCountResponse>("/api/admin/groups/count"),
  categories: () => api.get<AC.AdminGroupCategoriesResponse>("/api/admin/group-categories"),
  createCategory: (b: AC.AdminGroupCategoryInput) => api.post<{ ok: true; id: string }>("/api/admin/group-categories", b),
  updateCategory: (id: string, b: AC.AdminGroupCategoryInput) => api.patch<{ ok: true }>(`/api/admin/group-categories/${id$(id)}`, b),
  /** Refused while any group uses it: retire it instead. */
  removeCategory: (id: string) => api.delete<{ ok: true }>(`/api/admin/group-categories/${id$(id)}`),
};
