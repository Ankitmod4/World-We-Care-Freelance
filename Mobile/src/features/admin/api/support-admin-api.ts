/**
 * Support tickets for the team: help requests, complaints, payment disputes
 * and appeals. Support admins (support.manage) see every ticket; Finance
 * admins (finance.donations) see DISPUTE tickets only, because the server
 * filters by role. Contract: the Support namespace in @/types/api-types and
 * worldwecare.com/src/lib/support.ts.
 * PATCH and POST /messages answer with the whole ticket (AdminTicketResponse).
 */
import { api } from "@/lib/api";
import type { Support as S } from "@/types/api-types";

const id$ = (id: string) => encodeURIComponent(id);

export interface SupportAdminListQuery {
  /** Default ACTIVE (open or waiting for the member). */
  filter?: S.Filter;
  kind?: S.Kind;
  assigned?: "me" | "none";
  q?: string;
  page?: number;
  perPage?: number;
}

export const supportAdmin = {
  list: (q: SupportAdminListQuery) => api.get<S.AdminListResponse>("/api/admin/support/tickets", { ...q }),
  /** 404 when the ticket is outside what this admin may see. */
  get: (id: string) => api.get<S.AdminTicketResponse>(`/api/admin/support/tickets/${id$(id)}`),
  /** Status, priority or assignee (null = unassigned). Logged in the history. */
  update: (id: string, b: S.AdminUpdateRequest) => api.patch<S.AdminTicketResponse>(`/api/admin/support/tickets/${id$(id)}`, b),
  /**
   * A reply (the member is told; sets WAITING_MEMBER unless `status` is given)
   * or, with `internal`, a staff-only note the member never sees.
   */
  reply: (id: string, b: S.AdminReplyRequest) => api.post<S.AdminTicketResponse>(`/api/admin/support/tickets/${id$(id)}/messages`, b),
};
