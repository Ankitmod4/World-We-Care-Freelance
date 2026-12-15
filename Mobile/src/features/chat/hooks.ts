/**
 * Chat rooms state.
 *  - rooms / room detail / roster: plain queries.
 *  - timeline: an infinite query (page 0 = newest 30, then older pages by
 *    `before` cursor). New messages arrive over SSE (web) or by polling
 *    `?after=<cursor>` every 4 s (native) and are merged into page 0.
 *    Changes to loaded messages (edits, reactions, pins, approvals, removals,
 *    deletes) arrive as SSE `updated` / `deleted` events on the web, and on
 *    native by polling `messages/sync` with the ids on screen every 8 s; both
 *    patch the cached message in place.
 *  - outgoing messages live in local state until the server row replaces them
 *    ("sending" → server row, or "failed" with Retry / Discard).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { errorMessage, isApiError, useEventStream } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { useSession } from "@/features/auth";
import { toast } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";
import { CHAT_BODY_MAX, CHAT_PAGE, CHAT_STREAM_EVENTS, chatApi, chatStreamPath, cursorOf } from "./api";

export const chatKeys = {
  all: ["chat"] as const,
  roomsAll: ["chat", "rooms"] as const,
  rooms: (countryId: string) => ["chat", "rooms", countryId || "all"] as const,
  room: (slug: string) => ["chat", "room", slug] as const,
  members: (slug: string) => ["chat", "members", slug] as const,
  messages: (slug: string) => ["chat", "messages", slug] as const,
  poll: (slug: string) => ["chat", "poll", slug] as const,
  sync: (slug: string) => ["chat", "sync", slug] as const,
  requests: (slug: string) => ["chat", "requests", slug] as const,
};

type Pages = InfiniteData<M.ChatListMessagesResponse, string | null>;

const POLL_MS = 4000;
/** Native: how often loaded messages are re-checked for edits / reactions / removals. */
const SYNC_MS = 8000;
/** How many of the newest loaded messages the native sync watches. */
const SYNC_WINDOW = 50;
const READ_GAP_MS = 3000;

/* ── rooms ────────────────────────────────────────────────── */

export const useChatRooms = (countryId = "") =>
  useQuery({ queryKey: chatKeys.rooms(countryId), queryFn: async () => (await chatApi.rooms(countryId ? { countryId } : {})).rooms });

/** Sum of unread messages across joined rooms (for a tab badge). Light: refreshed at most once a minute. */
export function useChatUnreadTotal(): number {
  const q = useQuery({
    queryKey: chatKeys.rooms(""),
    queryFn: async () => (await chatApi.rooms()).rooms,
    staleTime: 60_000,
    select: (rooms: M.ChatRoomSummary[]) => rooms.reduce((sum, r) => sum + (r.isMember ? r.unread : 0), 0),
  });
  return q.data ?? 0;
}

export const useChatRoom = (slug: string) =>
  useQuery({ queryKey: chatKeys.room(slug), queryFn: async () => (await chatApi.room(slug)).room, enabled: !!slug });

export const useChatMembers = (slug: string, enabled = true) =>
  useQuery({ queryKey: chatKeys.members(slug), queryFn: async () => (await chatApi.members(slug)).members, enabled: !!slug && enabled });

function invalidateRoom(qc: QueryClient, slug: string) {
  void qc.invalidateQueries({ queryKey: chatKeys.room(slug) });
  void qc.invalidateQueries({ queryKey: chatKeys.roomsAll });
  void qc.invalidateQueries({ queryKey: chatKeys.members(slug) });
}

export function useJoinRoom(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => chatApi.join(slug),
    onSuccess: (r) => {
      const t = getT();
      toast(r.pending ? t("mobile.chat.joinRequestSent", "Request sent — a moderator will review it") : t("mobile.chat.joinedToast", "You're in!"), "success");
      invalidateRoom(qc, slug);
      void qc.invalidateQueries({ queryKey: chatKeys.messages(slug) });
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
}

export function useLeaveRoom(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => chatApi.leave(slug),
    onSuccess: () => {
      invalidateRoom(qc, slug);
      qc.removeQueries({ queryKey: chatKeys.messages(slug) });
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
}

export function usePanic(slug: string) {
  return useMutation({ mutationFn: () => chatApi.panic(slug) });
}

/* ── read markers ─────────────────────────────────────────── */

function clearUnread(qc: QueryClient, slug: string) {
  qc.setQueriesData<M.ChatRoomSummary[]>({ queryKey: chatKeys.roomsAll }, (rooms) =>
    rooms?.map((r) => (r.slug === slug && r.unread ? { ...r, unread: 0 } : r)),
  );
}

/** POST …/read at most once every few seconds (leading + trailing). No-op until `enabled` (a member). */
export function useMarkRead(slug: string, enabled: boolean) {
  const qc = useQueryClient();
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const on = useRef(enabled);
  on.current = enabled;

  const fire = useCallback(() => {
    last.current = Date.now();
    chatApi
      .read(slug)
      .then(() => clearUnread(qc, slug))
      .catch(() => undefined);
  }, [qc, slug]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return useCallback(() => {
    if (!on.current) return;
    const wait = READ_GAP_MS - (Date.now() - last.current);
    if (wait <= 0) return fire();
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      if (on.current) fire();
    }, wait);
  }, [fire]);
}

/* ── timeline cache helpers ───────────────────────────────── */

const byTime = (a: M.ChatMessage, b: M.ChatMessage) =>
  a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function isMessage(v: unknown): v is M.ChatMessage {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.createdAt === "string" && typeof o.body === "string";
}

/** Upserts server messages: replaces copies already loaded, appends the rest to the newest page. */
function mergeMessages(qc: QueryClient, slug: string, items: M.ChatMessage[]) {
  if (!items.length) return;
  qc.setQueryData<Pages>(chatKeys.messages(slug), (d) => {
    if (!d || !d.pages[0]) return d;
    const incoming = new Map(items.map((m) => [m.id, m]));
    const pages = d.pages.map((p) => ({
      ...p,
      items: p.items.map((m) => {
        const fresh = incoming.get(m.id);
        if (!fresh) return m;
        incoming.delete(m.id);
        return fresh;
      }),
    }));
    const first = pages[0];
    if (first && incoming.size) first.items = [...first.items, ...incoming.values()].sort(byTime);
    return { ...d, pages };
  });
}

/**
 * Applies server-side changes to messages already in the cache: `updated`
 * replaces copies in place (only when something actually changed; ids not
 * loaded yet are added to the newest page, e.g. a just-approved message),
 * `deleted` drops ids.
 */
function applyChanges(qc: QueryClient, slug: string, updated: M.ChatMessage[], deleted: readonly string[]) {
  if (!updated.length && !deleted.length) return;
  qc.setQueryData<Pages>(chatKeys.messages(slug), (d) => {
    if (!d || !d.pages[0]) return d;
    const fresh = new Map(updated.map((m) => [m.id, m]));
    const gone = new Set(deleted);
    let touched = false;
    const pages = d.pages.map((p) => {
      let pageTouched = false;
      const items = p.items.flatMap((m) => {
        if (gone.has(m.id)) {
          pageTouched = true;
          return [];
        }
        const next = fresh.get(m.id);
        if (!next) return [m];
        fresh.delete(m.id);
        if (JSON.stringify(next) === JSON.stringify(m)) return [m];
        pageTouched = true;
        return [next];
      });
      if (!pageTouched) return p;
      touched = true;
      return { ...p, items };
    });
    const first = pages[0];
    if (first && fresh.size) {
      touched = true;
      pages[0] = { ...first, items: [...first.items, ...fresh.values()].sort(byTime) };
    }
    return touched ? { ...d, pages } : d;
  });
}

function isIdList(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

/** Applies `fn` to one cached message; returning null drops it. */
function patchMessage(qc: QueryClient, slug: string, id: string, fn: (m: M.ChatMessage) => M.ChatMessage | null) {
  qc.setQueryData<Pages>(chatKeys.messages(slug), (d) =>
    d
      ? {
          ...d,
          pages: d.pages.map((p) => ({
            ...p,
            items: p.items.flatMap((m) => {
              if (m.id !== id) return [m];
              const next = fn(m);
              return next ? [next] : [];
            }),
          })),
        }
      : d,
  );
}

function toggleReaction(list: M.ChatReaction[], emoji: string): M.ChatReaction[] {
  const cur = list.find((r) => r.emoji === emoji);
  const next = cur
    ? list.map((r) => (r.emoji === emoji ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) } : r))
    : [...list, { emoji, count: 1, mine: true }];
  return next.filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
}

function setReaction(list: M.ChatReaction[], r: M.ChatReactResponse): M.ChatReaction[] {
  const others = list.filter((x) => x.emoji !== r.emoji);
  const next = r.count > 0 ? [...others, { emoji: r.emoji, count: r.count, mine: r.mine }] : others;
  return next.sort((a, b) => b.count - a.count);
}

/* ── timeline ─────────────────────────────────────────────── */

export type OutgoingStatus = "sending" | "failed";

/** A message as the timeline renders it: a server row, or a local outgoing copy. */
export interface TimelineMessage extends M.ChatMessage {
  local?: { status: OutgoingStatus; error?: string };
}

interface Outgoing {
  localId: string;
  status: OutgoingStatus;
  error?: string;
  request: M.ChatPostMessageRequest;
  message: M.ChatMessage;
}

export interface SendInput {
  body: string;
  isAnonymous: boolean;
  replyTo: M.ChatReplyPreview | null;
  attachments: M.ChatAttachment[];
  mentions: string[];
  /** Petitions / campaigns picked to show as cards (the full card, for the instant preview). */
  refs?: M.ChatRef[];
}

export interface SendResult {
  ok: boolean;
  error?: string;
}

export interface RoomTimelineOptions {
  /** The member may read this room (detail.canRead). */
  canRead: boolean;
  isMember: boolean;
  /** The room is joined on first post (PUBLIC + not a member yet). */
  autoJoins: boolean;
}

export function useRoomTimeline(slug: string, { canRead, isMember, autoJoins }: RoomTimelineOptions) {
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const [focused, setFocused] = useState(true);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const markRead = useMarkRead(slug, isMember);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const query = useInfiniteQuery({
    queryKey: chatKeys.messages(slug),
    queryFn: ({ pageParam, signal }) => chatApi.messages(slug, pageParam ? { before: pageParam, limit: CHAT_PAGE } : { limit: CHAT_PAGE }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.hasMoreBefore && last.beforeCursor ? last.beforeCursor : undefined),
    enabled: !!slug && canRead,
  });

  const server = useMemo(() => {
    const pages = query.data?.pages ?? [];
    const out: M.ChatMessage[] = [];
    for (let i = pages.length - 1; i >= 0; i--) out.push(...(pages[i]?.items ?? []));
    return out;
  }, [query.data]);

  // Resume point for SSE / polling: the newest server row.
  const newest = server.length ? server[server.length - 1] : undefined;
  const cursor = useRef<string | null>(null);
  cursor.current = newest ? cursorOf(newest) : query.data ? new Date(0).toISOString() : null;

  const onIncoming = useCallback(
    (items: M.ChatMessage[]) => {
      if (!items.length) return;
      mergeMessages(qc, slug, items);
      // Our own message can arrive over the stream before the POST resolves: drop the local copy.
      const own = items.filter((m) => m.isOwn);
      if (own.length)
        setOutgoing((list) => list.filter((o) => !(o.status === "sending" && own.some((m) => m.body === o.message.body && m.isAnonymous === o.message.isAnonymous))));
      if (items.some((m) => !m.isOwn)) markRead();
    },
    [qc, slug, markRead],
  );

  // SSE (web). Opened once per visit with the cursor at that moment; duplicates are merged by id.
  const [streamAfter, setStreamAfter] = useState<string | null>(null);
  const loaded = !!query.data;
  useEffect(() => {
    if (!loaded || !focused) {
      setStreamAfter(null);
      return;
    }
    setStreamAfter((s) => s ?? cursor.current);
  }, [loaded, focused]);

  const live = useEventStream({
    path: canRead && focused && streamAfter ? chatStreamPath(slug) : null,
    query: { after: streamAfter ?? undefined },
    events: CHAT_STREAM_EVENTS,
    onEvent: (name, data) => {
      if (name === "messages" && Array.isArray(data)) onIncoming(data.filter(isMessage));
      else if (name === "updated" && Array.isArray(data)) applyChanges(qc, slug, data.filter(isMessage), []);
      else if (name === "deleted" && isIdList(data)) applyChanges(qc, slug, [], data);
    },
  });

  // Polling fallback (native has no EventSource).
  useQuery({
    queryKey: chatKeys.poll(slug),
    queryFn: async () => {
      const after = cursor.current ?? new Date(0).toISOString();
      const r = await chatApi.messages(slug, { after });
      onIncoming(r.items);
      return r.afterCursor ?? after;
    },
    enabled: canRead && focused && loaded && !live.supported,
    refetchInterval: live.supported ? false : POLL_MS,
    staleTime: 0,
    gcTime: 0,
  });

  // Native: re-check the newest loaded messages for edits, reactions, pins, approvals and removals.
  const serverRef = useRef(server);
  serverRef.current = server;
  useQuery({
    queryKey: chatKeys.sync(slug),
    queryFn: async ({ signal }) => {
      const ids = serverRef.current.slice(-SYNC_WINDOW).map((m) => m.id);
      if (!ids.length) return 0;
      const r = await chatApi.sync(slug, ids, signal);
      applyChanges(qc, slug, r.updated, r.deleted);
      return r.updated.length + r.deleted.length;
    },
    enabled: canRead && focused && loaded && !live.supported,
    refetchInterval: live.supported ? false : SYNC_MS,
    staleTime: 0,
    gcTime: 0,
  });

  // Mark read after the first load and whenever the room comes back into view.
  useEffect(() => {
    if (loaded && focused && isMember) markRead();
  }, [loaded, focused, isMember, markRead]);

  /* ── send ── */

  const deliver = useCallback(
    async (o: Outgoing): Promise<SendResult> => {
      setOutgoing((list) => list.map((x) => (x.localId === o.localId ? { ...x, status: "sending", error: undefined } : x)));
      try {
        const r = await chatApi.send(slug, o.request);
        mergeMessages(qc, slug, [r.message]);
        setOutgoing((list) => list.filter((x) => x.localId !== o.localId));
        if (r.pending) toast(getT()("mobile.chat.sentForReview", "Sent for review — others will see it once a moderator approves"), "info");
        if (autoJoins || r.pending) invalidateRoom(qc, slug);
        markRead();
        return { ok: true };
      } catch (e) {
        const error = errorMessage(e, getT()("mobile.chat.sendFailed", "Couldn't send. Check your connection."));
        setOutgoing((list) => list.map((x) => (x.localId === o.localId ? { ...x, status: "failed", error } : x)));
        return { ok: false, error };
      }
    },
    [qc, slug, autoJoins, markRead],
  );

  const send = useCallback(
    (input: SendInput): Promise<SendResult> => {
      const body = input.body.trim();
      const t = getT();
      const refs = input.refs ?? [];
      if (!body && !input.attachments.length && !refs.length) return Promise.resolve({ ok: false, error: t("mobile.chat.writeFirst", "Write a message first.") });
      if (body.length > CHAT_BODY_MAX)
        return Promise.resolve({ ok: false, error: t("mobile.chat.tooLong", "Message is too long ({length}/{max}).", { length: t.number(body.length), max: t.number(CHAT_BODY_MAX) }) });
      const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const request: M.ChatPostMessageRequest = {
        body,
        ...(input.isAnonymous ? { isAnonymous: true } : {}),
        ...(input.replyTo ? { replyToId: input.replyTo.id } : {}),
        ...(input.attachments.length ? { attachments: input.attachments } : {}),
        ...(input.mentions.length ? { mentions: input.mentions } : {}),
        ...(refs.length ? { refs: refs.map((r) => ({ kind: r.kind, slug: r.slug })) } : {}),
      };
      const message: M.ChatMessage = {
        id: localId,
        authorId: me?.id ?? null,
        authorName: me?.displayName ?? t("mobile.chat.you", "You"),
        authorAvatar: me?.avatarUrl ?? null,
        body,
        isAnonymous: input.isAnonymous,
        isPinned: false,
        isOwn: true,
        pending: false,
        edited: false,
        createdAt: new Date().toISOString(),
        replyTo: input.replyTo,
        reactions: [],
        attachments: input.attachments,
        refs,
      };
      const o: Outgoing = { localId, status: "sending", request, message };
      setOutgoing((list) => [...list, o]);
      return deliver(o);
    },
    [me, deliver],
  );

  const retry = useCallback(
    (localId: string) => {
      const o = outgoing.find((x) => x.localId === localId);
      if (o) void deliver(o);
    },
    [outgoing, deliver],
  );

  const discard = useCallback((localId: string) => setOutgoing((list) => list.filter((x) => x.localId !== localId)), []);

  const messages = useMemo<TimelineMessage[]>(
    () => [...server, ...outgoing.map((o) => ({ ...o.message, local: { status: o.status, error: o.error } }))],
    [server, outgoing],
  );

  /* ── message actions (optimistic) ── */

  const findCached = useCallback((id: string) => server.find((m) => m.id === id), [server]);

  const pause = useCallback(() => qc.cancelQueries({ queryKey: chatKeys.messages(slug) }), [qc, slug]);
  const resync = useCallback(() => void qc.invalidateQueries({ queryKey: chatKeys.messages(slug) }), [qc, slug]);

  const react = useCallback(
    async (id: string, emoji: M.ChatReactionEmoji) => {
      const prev = findCached(id);
      if (!prev) return;
      await pause();
      patchMessage(qc, slug, id, (m) => ({ ...m, reactions: toggleReaction(m.reactions, emoji) }));
      try {
        const r = await chatApi.react(slug, id, emoji);
        patchMessage(qc, slug, id, (m) => ({ ...m, reactions: setReaction(m.reactions, r) }));
      } catch (e) {
        patchMessage(qc, slug, id, (m) => ({ ...m, reactions: prev.reactions }));
        toast(errorMessage(e), "error");
      }
    },
    [qc, slug, findCached, pause],
  );

  const edit = useCallback(
    async (id: string, text: string): Promise<boolean> => {
      const body = text.trim();
      const t = getT();
      if (!body) {
        toast(t("mobile.chat.emptyMessage", "Message can't be empty."), "error");
        return false;
      }
      if (body.length > CHAT_BODY_MAX) {
        toast(t("mobile.chat.tooLong", "Message is too long ({length}/{max}).", { length: t.number(body.length), max: t.number(CHAT_BODY_MAX) }), "error");
        return false;
      }
      const prev = findCached(id);
      if (!prev) return false;
      await pause();
      patchMessage(qc, slug, id, (m) => ({ ...m, body, edited: true }));
      try {
        const r = await chatApi.edit(slug, id, body);
        patchMessage(qc, slug, id, () => r.message);
        return true;
      } catch (e) {
        patchMessage(qc, slug, id, () => prev);
        toast(errorMessage(e), "error");
        return false;
      }
    },
    [qc, slug, findCached, pause],
  );

  const deleteOwn = useCallback(
    async (id: string) => {
      await pause();
      patchMessage(qc, slug, id, () => null);
      try {
        await chatApi.remove(slug, id);
        toast(getT()("mobile.chat.messageDeleted", "Message deleted."), "success");
      } catch (e) {
        toast(errorMessage(e), "error");
        resync();
      }
    },
    [qc, slug, pause, resync],
  );

  const moderate = useCallback(
    async (id: string, action: "pin" | "unpin" | "remove" | "approve") => {
      await pause();
      patchMessage(qc, slug, id, (m) =>
        action === "remove" ? null : action === "approve" ? { ...m, pending: false } : { ...m, isPinned: action === "pin" },
      );
      try {
        await chatApi.moderate(slug, id, action);
        if (action !== "approve") void qc.invalidateQueries({ queryKey: chatKeys.room(slug) });
        const t = getT();
        toast(
          {
            pin: t("mobile.chat.pinnedToast", "Pinned to the top"),
            unpin: t("mobile.chat.unpinnedToast", "Unpinned."),
            remove: t("mobile.chat.removedToast", "Removed from the room."),
            approve: t("mobile.chat.approvedToast", "Approved"),
          }[action],
          "success",
        );
      } catch (e) {
        toast(errorMessage(e), "error");
        resync();
      }
    },
    [qc, slug, pause, resync],
  );

  const report = useCallback(
    (id: string, reason: M.ChatReportReason, notes?: string) => chatApi.report(slug, id, reason, notes),
    [slug],
  );

  return {
    query,
    messages,
    hasOlder: !!query.hasNextPage,
    loadingOlder: query.isFetchingNextPage,
    loadOlder: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
    },
    live: { supported: live.supported, connected: live.connected },
    send,
    retry,
    discard,
    react,
    edit,
    deleteOwn,
    moderate,
    report,
    markRead,
  };
}

/* ── join requests (room moderators) ───────────────────────── */

export const useJoinRequests = (slug: string, enabled: boolean) =>
  useQuery({ queryKey: chatKeys.requests(slug), queryFn: async () => (await chatApi.requests(slug)).requests, enabled: !!slug && enabled });

export function useDecideJoinRequest(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, action }: { userId: string; action: M.ChatDecideJoinRequest["action"] }) => chatApi.decideRequest(slug, userId, action),
    onSuccess: (_r, v) => {
      const t = getT();
      toast(v.action === "approve" ? t("mobile.chat.requestApproved", "Approved — they're in") : t("mobile.chat.requestDeclined", "Request declined."), v.action === "approve" ? "success" : "info");
      void qc.invalidateQueries({ queryKey: chatKeys.requests(slug) });
      invalidateRoom(qc, slug);
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
}

/** True when an error is the "join first" 403 from members / messages. */
export const isLockedError = (e: unknown) => isApiError(e) && e.status === 403 && e.body?.locked === true;
