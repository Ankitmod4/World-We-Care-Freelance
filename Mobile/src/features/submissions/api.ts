/**
 * What the member sent in, and changing their mind about it.
 * Contract: worldwecare.com/docs/features/content.md (My submissions).
 */
import type { Href } from "expo-router";
import { api } from "@/lib/api";
import type { Account as A } from "@/types/api-types";

export const submissionKeys = { all: ["submissions"] as const, list: ["submissions", "list"] as const };

export const submissionsApi = {
  list: () => api.get<A.SubmissionsResponse>("/api/user/submissions"),
  values: (kind: A.SubmissionKind, id: string) => api.get<A.SubmissionValuesResponse>(`/api/user/submissions/${kind}/${encodeURIComponent(id)}`),
  end: (kind: A.SubmissionKind, id: string) => api.delete<A.SubmissionEndResponse>(`/api/user/submissions/${kind}/${encodeURIComponent(id)}`),
};

const FORMS = { event: "/events/new", petition: "/petitions/new", campaign: "/campaigns/new", place: "/places/new", hero: "/town-heroes/new" } as const satisfies Record<A.SubmissionKind, Href>;

/** The kind's own form, filled in. */
export const editHref = (kind: A.SubmissionKind, id: string): Href => ({ pathname: FORMS[kind], params: { edit: id } });
