/**
 * Notifications inbox. Contract: worldwecare.com/docs/features/account.md (Notifications → Inbox).
 * No SSE for member notifications: the app polls while it is open, and every
 * notification is also sent as a push (platform.md § F), which refreshes the inbox.
 */
import { api } from "@/lib/api";
import type { Account } from "@/types/api-types";

export const NOTIFICATIONS_PAGE_SIZE = 25;

export const notificationsApi = {
  /** GET /api/user/notifications?cursor&limit: `unread` is the global total. */
  list: (cursor?: string, signal?: AbortSignal) =>
    api.get<Account.AccountNotificationsResponse>("/api/user/notifications", { cursor, limit: NOTIFICATIONS_PAGE_SIZE }, signal),
  /** POST /api/user/notifications/read {ids?}: no ids (or []) marks everything read. */
  markRead: (ids?: string[]) =>
    api.post<{ ok: true }>("/api/user/notifications/read", (ids ? { ids } : {}) satisfies Account.AccountMarkNotificationsReadRequest),
};
