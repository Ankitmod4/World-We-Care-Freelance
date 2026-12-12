/**
 * Verification review queue (first responders, teachers, organisations).
 * Contract: the Verification namespace in @/types/api-types and
 * worldwecare.com/docs/features/verification.md. The server shows only the
 * kinds the admin's roles cover (responders / education / rescue).
 */
import { api } from "@/lib/api";
import type { Verification as V } from "@/types/api-types";

const id$ = (id: string) => encodeURIComponent(id);

export type VerificationListStatus = "SUBMITTED" | "NEEDS_INFO" | "APPROVED" | "REJECTED" | "SUSPENDED" | "ALL";

export interface VerificationListQuery {
  kind?: V.Kind;
  /** Default SUBMITTED (oldest first). */
  status?: VerificationListStatus;
  q?: string;
  page?: number;
  perPage?: number;
}

export const verificationsAdmin = {
  list: (q: VerificationListQuery) => api.get<V.AdminListResponse>("/api/admin/verifications", { ...q }),
  /** 404 when the admin's roles don't cover this kind. */
  get: (id: string) => api.get<V.AdminDetailResponse>(`/api/admin/verifications/${id$(id)}`),
  /** Message required (≥5 characters) for REJECT, REQUEST_INFO and SUSPEND; the applicant reads it. */
  decide: (id: string, b: V.AdminDecisionRequest) => api.post<V.AdminDetailResponse>(`/api/admin/verifications/${id$(id)}/decision`, b),
  /** Internal; never shown to the applicant. */
  note: (id: string, b: V.AdminNoteRequest) => api.post<V.AdminDetailResponse>(`/api/admin/verifications/${id$(id)}/notes`, b),
  /** A 5-minute signed link, relative to the site (open buildUrl(url)). Recorded in the audit log. */
  documentLink: (documentId: string) => api.post<V.DocumentLinkResponse>(`/api/admin/verifications/documents/${id$(documentId)}/link`),
};
