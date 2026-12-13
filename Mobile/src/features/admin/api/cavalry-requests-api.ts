/**
 * Cavalry moderation: help requests (Rescue, rescue.manage) and incident
 * reports (First Responders, responders.manage). Super Admins see both.
 * Contract: the Cavalry namespace in @/types/api-types (the AidAdmin* types)
 * and worldwecare.com/src/lib/aid-admin.ts. The server only ever returns the
 * sections this admin moderates; the list's `sections` says which.
 * Every action answers with the whole request (AidAdminDetail).
 */
import { api } from "@/lib/api";
import type { Cavalry as Cv, MessagingLive as ML, ReportStatus } from "@/types/api-types";

const id$ = (id: string) => encodeURIComponent(id);

export interface AidAdminListQuery {
  /** Default PENDING. */
  filter?: Cv.AidAdminFilter;
  /** Leave out for every section this admin moderates. */
  section?: ML.CavalrySection;
  q?: string;
  page?: number;
  perPage?: number;
}

export interface AidAdminReportsQuery {
  /** Default OPEN. */
  status?: ReportStatus | "ALL";
  page?: number;
  perPage?: number;
}

export const cavalryRequestsAdmin = {
  list: (q: AidAdminListQuery) => api.get<Cv.AidAdminListResponse>("/api/admin/cavalry/requests", { ...q }),
  /** 404 when the request is in a section this admin doesn't moderate. */
  get: (id: string) => api.get<Cv.AidAdminDetail>(`/api/admin/cavalry/requests/${id$(id)}`),
  /**
   * `remove` needs a reason (≥5 characters); the author reads it. For resolve,
   * close and reopen the reason becomes a public update from the team.
   */
  decide: (id: string, b: Cv.AidDecisionRequest) => api.post<Cv.AidAdminDetail>(`/api/admin/cavalry/requests/${id$(id)}/decision`, b),
  /** Hide or bring back one update on the request. */
  moderateUpdate: (updateId: string, b: Cv.AidUpdateModeration) => api.post<Cv.AidAdminDetail>(`/api/admin/cavalry/updates/${id$(updateId)}`, b),
  reports: (q: AidAdminReportsQuery) => api.get<Cv.AidAdminReportsResponse>("/api/admin/cavalry/reports", { ...q }),
  /** `takeDown` needs a reason (≥5 characters) and closes the request's other open reports. */
  closeReport: (id: string, b: Cv.AidReportAction) => api.post<Cv.AidAdminDetail>(`/api/admin/cavalry/reports/${id$(id)}`, b),
};
