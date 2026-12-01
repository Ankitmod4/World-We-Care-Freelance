/**
 * Direct messages (1:1 threads with message requests).
 * Contract: worldwecare.com/docs/features/messaging-live.md → "Direct Messages → …".
 *
 *  - Inbox:   GET  /api/user/messages?box=primary|requests (max 100, no paging)
 *  - Badges:  GET  /api/user/messages/unread → { inbox, requests } (threads, not messages)
 *  - Thread:  GET  /api/user/messages/thread/<userId>?cursor= (30 per page, keyset, chronological)
 *  - Send:    POST /api/user/messages/thread/<userId> { body, imageUrl } → 201 (creates the conversation)
 *  - Request: POST …/conversations/<id>/accept | decline (decline hard-deletes for both)
 *  - Seen:    POST …/conversations/<id>/read · Typing: POST …/conversations/<id>/typing
 *  - Stream:  GET  …/conversations/<id>/stream?after=<iso>|<id> (SSE: messages / deleted / seen / typing / gone; 404 if not yours)
 *  - Delete:  DELETE /api/user/messages/messages/<id> (sender only, soft delete)
 */
import { api } from "@/lib/api";
import type { MessagingLive as ML } from "@/types/api-types";

const e = encodeURIComponent;

/** Server-side limits (src/lib/dm.ts). */
export const DM_BODY_MAX = 4000;
export const DM_PAGE_SIZE = 30;
/** The web client throttles typing pings to one every 3 s; the server shows "typing" for 6 s. */
export const DM_TYPING_THROTTLE_MS = 3000;

export const DM_STREAM_EVENTS = ["messages", "deleted", "seen", "typing", "gone"] as const;

export const dmApi = {
  list: (box: ML.DmBox, signal?: AbortSignal) => api.get<ML.DmListConversationsResponse>("/api/user/messages", { box }, signal),
  unread: (signal?: AbortSignal) => api.get<ML.DmUnreadResponse>("/api/user/messages/unread", undefined, signal),
  thread: (userId: string, cursor?: string, signal?: AbortSignal) =>
    api.get<ML.DmThreadResponse>(`/api/user/messages/thread/${e(userId)}`, { cursor }, signal),
  send: (userId: string, body: ML.DmSendRequest) => api.post<ML.DmSendResponse>(`/api/user/messages/thread/${e(userId)}`, body),
  accept: (conversationId: string) => api.post<ML.ChatOk>(`/api/user/messages/conversations/${e(conversationId)}/accept`),
  decline: (conversationId: string) => api.post<ML.ChatOk>(`/api/user/messages/conversations/${e(conversationId)}/decline`),
  read: (conversationId: string) => api.post<ML.ChatOk>(`/api/user/messages/conversations/${e(conversationId)}/read`),
  typing: (conversationId: string) => api.post<ML.ChatOk>(`/api/user/messages/conversations/${e(conversationId)}/typing`),
  deleteMessage: (messageId: string) => api.delete<ML.ChatOk>(`/api/user/messages/messages/${e(messageId)}`),
  streamPath: (conversationId: string) => `/api/user/messages/conversations/${e(conversationId)}/stream`,
};
