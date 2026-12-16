/**
 * Confession Wall moderation (confessions.moderate).
 * Contract: the Confessions namespace in @/types/api-types and
 * worldwecare.com/src/lib/confessions-admin.ts. Moderators never see who
 * wrote an anonymous post, except through `reveal`, which works only once
 * it has been reported, needs a reason and is logged in its history.
 * Categories go through categoriesAdmin with the "confession" kind.
 */
import { api } from "@/lib/api";
import type { Confessions as C, ReportStatus } from "@/types/api-types";

const id$ = (id: string) => encodeURIComponent(id);

export interface ConfessionListQuery {
  /** Default PENDING. */
  status?: C.AdminStatus;
  q?: string;
  /** A category slug. */
  category?: string;
  page?: number;
  perPage?: number;
}

export interface ConfessionReportsQuery {
  /** Default OPEN. */
  status?: ReportStatus;
  page?: number;
  perPage?: number;
}

export const confessionsAdmin = {
  list: (q: ConfessionListQuery) => api.get<C.AdminListResponse>("/api/admin/confessions", { ...q }),
  /** Comments include removed ones; anonymous authors are left out. */
  get: (id: string) => api.get<C.AdminDetailResponse>(`/api/admin/confessions/${id$(id)}`),
  /** `remove` needs a reason (≥5 characters); the author reads it. 409: someone else acted first. */
  decide: (id: string, b: C.DecisionRequest) => api.post<C.AdminDetailResponse>(`/api/admin/confessions/${id$(id)}/decision`, b),
  /** `remove` needs a reason (≥5 characters). Answers with the whole confession. */
  comment: (commentId: string, b: C.CommentActionRequest) => api.post<C.AdminDetailResponse>(`/api/admin/confessions/comments/${id$(commentId)}`, b),
  /** Reported anonymous posts only; reason ≥10 characters; logged in the confession's history. */
  reveal: (b: C.RevealRequest) => api.post<C.RevealResponse>("/api/admin/confessions/reveal", b),
  /** Bars (or lets back) the author of that post from posting and commenting on the wall. Reason needed to block. */
  block: (b: C.BlockRequest) => api.post<{ blocked: boolean }>("/api/admin/confessions/block", b),
  /** Suspend the author of a reported post from the whole site, without revealing who they are. */
  suspendAuthor: (b: C.SuspendRequest) => api.post<{ suspended: true; until: string }>("/api/admin/confessions/suspend", b),
  reports: (q: ConfessionReportsQuery) => api.get<C.ReportListResponse>("/api/admin/confessions/reports", { ...q }),
  /** `takeDown` (resolve only) also takes the reported thing down, which closes its other open reports. */
  closeReport: (id: string, b: C.CloseReportRequest) => api.post<C.CloseReportResponse>(`/api/admin/confessions/reports/${id$(id)}`, b),
  settings: () => api.get<C.Settings>("/api/admin/confessions/settings"),
  saveSettings: (b: C.Settings) => api.put<C.Settings>("/api/admin/confessions/settings", b),
};
