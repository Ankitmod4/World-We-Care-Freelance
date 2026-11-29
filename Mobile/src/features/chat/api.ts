/**
 * Chat rooms (topic & support rooms).
 * Contract: worldwecare.com/docs/features/messaging-live.md → "Chat Rooms → …".
 */
import { api } from "@/lib/api";
import type { MessagingLive as M } from "@/types/api-types";

const e = encodeURIComponent;
const room = (slug: string) => `/api/user/chatrooms/${e(slug)}`;

/** Server rules mirrored on the device. */
export const CHAT_BODY_MAX = 2000;
export const CHAT_MAX_ATTACHMENTS = 4;
export const CHAT_PAGE = 30;
/** Same author within 5 minutes on the same day = one "turn" (src/lib/chat-grouping.ts). */
export const GROUP_WINDOW_MS = 5 * 60_000;
/** Exact code points the server accepts (❤️ carries U+FE0F). */
export const CHAT_REACTIONS: readonly M.ChatReactionEmoji[] = ["❤️", "🙏", "🫂", "👍", "🎉", "😢"];

export const chatStreamPath = (slug: string) => `${room(slug)}/stream`;

export const chatApi = {
  rooms: (q: M.ChatListRoomsQuery = {}) => api.get<M.ChatListRoomsResponse>("/api/user/chatrooms", { ...q }),
  room: (slug: string) => api.get<M.ChatRoomDetailResponse>(room(slug)),
  join: (slug: string) => api.post<M.ChatJoinResponse>(`${room(slug)}/join`),
  leave: (slug: string) => api.post<M.ChatLeaveResponse>(`${room(slug)}/leave`),
  members: (slug: string) => api.get<M.ChatMembersResponse>(`${room(slug)}/members`),
  messages: (slug: string, q: M.ChatListMessagesQuery, signal?: AbortSignal) =>
    api.get<M.ChatListMessagesResponse>(`${room(slug)}/messages`, { ...q }, signal),
  send: (slug: string, b: M.ChatPostMessageRequest) => api.post<M.ChatPostMessageResponse>(`${room(slug)}/messages`, b),
  edit: (slug: string, id: string, body: string) =>
    api.patch<M.ChatEditMessageResponse>(`${room(slug)}/messages/${e(id)}`, { action: "edit", body } satisfies M.ChatPatchMessageRequest),
  report: (slug: string, id: string, reason: M.ChatReportReason, notes?: string) =>
    api.patch<M.ChatReportMessageResponse>(`${room(slug)}/messages/${e(id)}`, { action: "report", reason, ...(notes ? { notes } : {}) } satisfies M.ChatPatchMessageRequest),
  /** Room-moderator actions. */
  moderate: (slug: string, id: string, action: "pin" | "unpin" | "remove" | "approve") =>
    api.patch<M.ChatOk>(`${room(slug)}/messages/${e(id)}`, { action } satisfies M.ChatPatchMessageRequest),
  remove: (slug: string, id: string) => api.delete<M.ChatOk>(`${room(slug)}/messages/${e(id)}`),
  react: (slug: string, id: string, emoji: M.ChatReactionEmoji) =>
    api.post<M.ChatReactResponse>(`${room(slug)}/messages/${e(id)}/react`, { emoji } satisfies M.ChatReactRequest),
  panic: (slug: string) => api.post<M.ChatPanicResponse>(`${room(slug)}/panic`),
  read: (slug: string) => api.post<M.ChatOk>(`${room(slug)}/read`),
};

/** "<createdAt>|<id>" — the tie-safe keyset cursor the API expects. */
export const cursorOf = (m: Pick<M.ChatMessage, "createdAt" | "id">) => `${m.createdAt}|${m.id}`;
