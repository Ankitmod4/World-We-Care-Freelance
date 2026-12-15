/**
 * Groups: members gather around a cause, run missions (campaigns started in
 * the group) and post petitions into it. Server: worldwecare.com/src/lib/groups.ts.
 */
import { api } from "@/lib/api";
import type { Groups as G } from "@/types/api-types";

const e = encodeURIComponent;
export const GROUPS_PAGE = 20;

export const groupsApi = {
  categories: () => api.get<G.CategoriesResponse>("/api/user/groups/categories"),
  list: (q: G.ListQuery, signal?: AbortSignal) => api.get<G.ListResponse>("/api/user/groups", { take: GROUPS_PAGE, ...q }, signal),
  mine: () => api.get<G.MineResponse>("/api/user/groups/mine"),
  detail: (slug: string) => api.get<G.DetailResponse>(`/api/user/groups/${e(slug)}`),
  members: (slug: string) => api.get<G.MembersResponse>(`/api/user/groups/${e(slug)}/members`),
  create: (b: G.CreateRequest) => api.post<G.CreateResponse>("/api/user/groups", b),
  join: (slug: string) => api.post<G.JoinResponse>(`/api/user/groups/${e(slug)}/join`),
  leave: (slug: string) => api.delete<G.JoinResponse>(`/api/user/groups/${e(slug)}/join`),
  postable: (petitionSlug: string) => api.get<G.PostableResponse>("/api/user/groups/postable", { petition: petitionSlug }),
  sharePetition: (slug: string, b: G.SharePetitionRequest) => api.post<{ ok: true }>(`/api/user/groups/${e(slug)}/petitions`, b),
  removePetition: (slug: string, petitionId: string) => api.delete<{ ok: true }>(`/api/user/groups/${e(slug)}/petitions/${e(petitionId)}`),
  vote: (slug: string, petitionId: string, b: G.VoteRequest) => api.post<G.VoteResponse>(`/api/user/groups/${e(slug)}/petitions/${e(petitionId)}/vote`, b),
  petitionChoices: (slug: string, q: { q?: string; petition?: string }, signal?: AbortSignal) =>
    api.get<G.PetitionChoicesResponse>(`/api/user/groups/${e(slug)}/petition-choices`, q, signal),
  removeMember: (slug: string, userId: string) => api.delete<G.RemoveMemberResponse>(`/api/user/groups/${e(slug)}/members/${e(userId)}`),
  restoreMember: (slug: string, userId: string) => api.delete<{ ok: true }>(`/api/user/groups/${e(slug)}/removed/${e(userId)}`),
};
