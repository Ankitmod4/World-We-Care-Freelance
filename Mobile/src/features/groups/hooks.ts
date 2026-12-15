import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { getT } from "@/lib/i18n";
import type { Groups as G } from "@/types/api-types";
import { toast } from "@/ui";
import { groupsApi, GROUPS_PAGE } from "./api";

/** Query keys. Prefix ["groups"] so everything can be refreshed at once. */
export const groupKeys = {
  all: ["groups"] as const,
  categories: ["groups", "categories"] as const,
  list: (category: string, q: string) => ["groups", "list", category, q] as const,
  mine: ["groups", "mine"] as const,
  detail: (slug: string) => ["groups", "detail", slug] as const,
  members: (slug: string) => ["groups", "members", slug] as const,
  postable: (petition: string) => ["groups", "postable", petition] as const,
  choices: (slug: string, q: string, petition: string) => ["groups", "choices", slug, q, petition] as const,
};

const HOUR = 60 * 60 * 1000;

export const useGroupCategories = () =>
  useQuery({ queryKey: groupKeys.categories, queryFn: async () => (await groupsApi.categories()).categories, staleTime: HOUR });

export function useGroups(f: { category: string; q: string }) {
  const query = useInfiniteQuery({
    queryKey: groupKeys.list(f.category, f.q),
    queryFn: ({ pageParam, signal }) => groupsApi.list({ category: f.category || undefined, q: f.q || undefined, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.groups.length < GROUPS_PAGE ? undefined : all.length + 1),
    placeholderData: keepPreviousData,
  });
  return { ...query, groups: query.data?.pages.flatMap((p) => p.groups) ?? [] };
}

export const useMyGroups = () => useQuery({ queryKey: groupKeys.mine, queryFn: async () => (await groupsApi.mine()).groups });

export const useGroup = (slug: string) => useQuery({ queryKey: groupKeys.detail(slug), queryFn: async () => (await groupsApi.detail(slug)).group, enabled: !!slug });

export const useGroupMembers = (slug: string) => useQuery({ queryKey: groupKeys.members(slug), queryFn: () => groupsApi.members(slug), enabled: !!slug });

/** Live petitions the member can post into the group; `petition` (a slug) comes back as `selected`. */
export const usePetitionChoices = (slug: string, q: string, petition: string) =>
  useQuery({
    queryKey: groupKeys.choices(slug, q, petition),
    queryFn: ({ signal }) => groupsApi.petitionChoices(slug, { q: q || undefined, petition: petition || undefined }, signal),
    enabled: !!slug,
    placeholderData: keepPreviousData,
  });

/** The member's groups for "Ask a group" on a petition: already there? weekly limit? Fetched when the sheet opens. */
export const usePostableGroups = (petitionSlug: string, enabled: boolean) =>
  useQuery({ queryKey: groupKeys.postable(petitionSlug), queryFn: async () => (await groupsApi.postable(petitionSlug)).groups, enabled: enabled && !!petitionSlug });

/** Post a petition into the group: opens the members' vote. */
export function useSharePetition(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: G.SharePetitionRequest) => groupsApi.sharePetition(slug, b),
    onSettled: () => void qc.invalidateQueries({ queryKey: groupKeys.all }),
  });
}

/**
 * Vote on a petition up for the group's vote. The tally moves at once;
 * the server's answer (and whether it's now backed) replaces it.
 */
export function useVote(slug: string) {
  const qc = useQueryClient();
  const key = groupKeys.detail(slug);
  return useMutation({
    mutationFn: (v: { petitionId: string; support: boolean }) => groupsApi.vote(slug, v.petitionId, { support: v.support }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<G.GroupDetail>(key);
      if (before?.votes) {
        qc.setQueryData<G.GroupDetail>(key, {
          ...before,
          votes: before.votes.map((p) => {
            if (p.id !== v.petitionId) return p;
            const was = p.myVote;
            return {
              ...p,
              myVote: v.support,
              support: p.support + (v.support ? 1 : 0) - (was === true ? 1 : 0),
              against: p.against + (v.support ? 0 : 1) - (was === false ? 1 : 0),
            };
          }),
        });
      }
      return { before };
    },
    onSuccess: (r) => {
      if (r.endorsed) toast(getT()("mobile.groups.nowBacked", "Two thirds reached: the group now supports this petition"), "success");
    },
    onError: (err, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before);
      toast(errorMessage(err), "error");
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });
}

/** Take a petition out of the group (its poster, or the owner/moderators). */
export function useRemoveGroupPetition(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (petitionId: string) => groupsApi.removePetition(slug, petitionId),
    onSuccess: () => toast(getT()("mobile.groups.petitionRemoved", "Taken out of the group"), "success"),
    onError: (err) => toast(errorMessage(err), "error"),
    onSettled: () => void qc.invalidateQueries({ queryKey: groupKeys.all }),
  });
}

/** Owner/moderators: remove a member (and every petition they posted), or let a removed one back in. */
export function useManageMember(slug: string) {
  const qc = useQueryClient();
  const settle = () => void qc.invalidateQueries({ queryKey: groupKeys.all });
  const remove = useMutation({
    mutationFn: (m: { id: string; name: string }) => groupsApi.removeMember(slug, m.id),
    onSuccess: (r, m) => {
      const t = getT();
      toast(
        r.petitionsRemoved
          ? t.plural("mobile.groups.removedWithPetitions", r.petitionsRemoved, { one: "{name} was removed, with {count} petition", other: "{name} was removed, with {count} petitions" }, { name: m.name })
          : t("mobile.groups.removedMember", "{name} was removed", { name: m.name }),
        "success",
      );
    },
    onError: (err) => toast(errorMessage(err), "error"),
    onSettled: settle,
  });
  const restore = useMutation({
    mutationFn: (m: { id: string; name: string }) => groupsApi.restoreMember(slug, m.id),
    onSuccess: (_r, m) => toast(getT()("mobile.groups.letBackIn", "{name} can join again", { name: m.name }), "success"),
    onError: (err) => toast(errorMessage(err), "error"),
    onSettled: settle,
  });
  return { remove, restore };
}

/** Join or leave, then refresh every list that shows membership. */
export function useMembership(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (join: boolean) => (join ? groupsApi.join(slug) : groupsApi.leave(slug)),
    onSettled: () => void qc.invalidateQueries({ queryKey: groupKeys.all }),
    onError: (err) => toast(errorMessage(err), "error"),
  });
}
