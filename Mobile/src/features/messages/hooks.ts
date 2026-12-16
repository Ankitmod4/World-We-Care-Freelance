import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { useSession } from "@/features/auth";
import { uploadImage, type PickedImage } from "@/features/media";
import { errorMessage, isApiError, sseSupported, useEventStream } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { toast } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";
import { dmApi, DM_STREAM_EVENTS, DM_TYPING_THROTTLE_MS } from "./api";

/** Query keys for direct messages. Prefix ["dm"] so the whole module can be invalidated. */
export const dmKeys = {
  all: ["dm"] as const,
  lists: ["dm", "list"] as const,
  list: (box: ML.DmBox) => ["dm", "list", box] as const,
  unread: ["dm", "unread"] as const,
  search: (q: string) => ["dm", "search", q] as const,
  thread: (userId: string) => ["dm", "thread", userId] as const,
  poll: (userId: string) => ["dm", "poll", userId] as const,
};

/** Native has no EventSource: poll the newest page of the open thread instead (deletes in it and the typing state are picked up too). */
const THREAD_POLL_MS = 4000;
/** Badge counts (spec: 15–30 s in the foreground). */
const UNREAD_POLL_MS = 20_000;
/** Safety net if a typing:false frame never arrives (server window is 6 s). */
const TYPING_FALLBACK_MS = 7000;

type ThreadPages = InfiniteData<ML.DmThreadResponse, string | undefined>;
type Summary = ML.DmConversationSummary;

/* ── helpers ─────────────────────────────────────────────── */

function byTime(a: ML.DmMessage, b: ML.DmMessage): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Union by id, chronological. A delete is final, so a stale copy never "un-deletes" a message. */
function mergeMessages(base: readonly ML.DmMessage[], incoming: readonly ML.DmMessage[]): ML.DmMessage[] {
  const map = new Map<string, ML.DmMessage>();
  for (const m of base) map.set(m.id, m);
  for (const m of incoming) {
    const prev = map.get(m.id);
    map.set(m.id, prev?.deleted && !m.deleted ? prev : m);
  }
  return [...map.values()].sort(byTime);
}

function patchThread(qc: QueryClient, userId: string, fn: (head: ML.DmThreadResponse) => ML.DmThreadResponse) {
  qc.setQueryData<ThreadPages>(dmKeys.thread(userId), (old) => {
    const head = old?.pages[0];
    if (!old || !head) return old;
    return { ...old, pages: [fn(head), ...old.pages.slice(1)] };
  });
}

function mapThreadMessages(qc: QueryClient, userId: string, fn: (m: ML.DmMessage) => ML.DmMessage) {
  qc.setQueryData<ThreadPages>(dmKeys.thread(userId), (old) =>
    old ? { ...old, pages: old.pages.map((p) => ({ ...p, messages: p.messages.map(fn) })) } : old,
  );
}

/** Folds a fresh newest page (poll) into the cached thread. */
function applyLatest(qc: QueryClient, userId: string, latest: ML.DmThreadResponse) {
  qc.setQueryData<ThreadPages>(dmKeys.thread(userId), (old) => {
    const head = old?.pages[0];
    if (!old || !head) return old;
    // Declined (hard-deleted) or re-created: the old pages no longer exist.
    if (head.conversationId !== latest.conversationId) return { pages: [latest], pageParams: [undefined] };
    const { messages, nextCursor: _ignored, ...meta } = latest;
    return { ...old, pages: [{ ...head, ...meta, messages: mergeMessages(head.messages, messages) }, ...old.pages.slice(1)] };
  });
}

function isDmMessage(x: unknown): x is ML.DmMessage {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.senderId === "string" && typeof o.createdAt === "string" && typeof o.isOwn === "boolean";
}

function readSeen(x: unknown): string | null | undefined {
  if (!x || typeof x !== "object" || !("otherLastReadAt" in x)) return undefined;
  const v = (x as { otherLastReadAt: unknown }).otherLastReadAt;
  return typeof v === "string" ? v : v === null ? null : undefined;
}

function readTyping(x: unknown): boolean | undefined {
  if (!x || typeof x !== "object" || !("typing" in x)) return undefined;
  const v = (x as { typing: unknown }).typing;
  return typeof v === "boolean" ? v : undefined;
}

/** True while the app is in the foreground (read receipts only fire when the thread is really visible). */
function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === "active" || AppState.currentState == null);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => sub.remove();
  }, []);
  return active;
}

/** True while this screen is the focused route. */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}

/* ── inbox & badges ──────────────────────────────────────── */

export function useDmUnreadCounts() {
  const signedIn = useSession((s) => !!s.user);
  return useQuery({
    queryKey: dmKeys.unread,
    queryFn: ({ signal }) => dmApi.unread(signal),
    enabled: signedIn,
    refetchInterval: UNREAD_POLL_MS,
  });
}

/** Total threads with unread messages (inbox + requests), for the Messages tab badge. */
export function useDmUnread(): number {
  const q = useDmUnreadCounts();
  return (q.data?.inbox ?? 0) + (q.data?.requests ?? 0);
}

export function useDmConversations(box: ML.DmBox, enabled = true) {
  return useQuery({
    queryKey: dmKeys.list(box),
    queryFn: async ({ signal }) => (await dmApi.list(box, signal)).conversations,
    placeholderData: (prev) => prev,
    enabled,
  });
}

/* ── thread ──────────────────────────────────────────────── */

export interface PendingDm {
  tempId: string;
  body: string;
  /** Uploaded URL (set once the photo upload succeeded, so a retry doesn't upload twice). */
  imageUrl: string | null;
  image: PickedImage | null;
  createdAt: string;
  status: "sending" | "failed";
  error?: string;
}

/**
 * Everything the open thread needs: pages of history (older via fetchOlder),
 * live updates (SSE on web, 4 s poll on native), read receipts, typing state,
 * and optimistic sends with retry.
 */
export function useDmThread(userId: string) {
  const qc = useQueryClient();
  const focused = useScreenFocused();
  const appActive = useAppActive();

  const query = useInfiniteQuery({
    queryKey: dmKeys.thread(userId),
    queryFn: ({ pageParam, signal }) => dmApi.thread(userId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!userId,
  });

  const head = query.data?.pages[0];
  const conversationId = head?.conversationId ?? null;

  const messages = useMemo(() => {
    const pages = query.data?.pages ?? [];
    return mergeMessages([], pages.flatMap((p) => p.messages));
  }, [query.data]);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  /* real-time: SSE where supported */
  const [after, setAfter] = useState<string | null>(null);
  useEffect(() => {
    if (!conversationId) {
      setAfter(null);
      return;
    }
    const last = messagesRef.current[messagesRef.current.length - 1];
    // "<createdAt>|<id>": tie-safe, so a message sharing the boundary millisecond isn't skipped.
    setAfter(last ? `${last.createdAt}|${last.id}` : new Date(0).toISOString());
  }, [conversationId]);

  const [otherTyping, setOtherTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setTyping = useCallback((typing: boolean) => {
    setOtherTyping(typing);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (typing) typingTimer.current = setTimeout(() => setOtherTyping(false), TYPING_FALLBACK_MS);
  }, []);
  useEffect(() => () => {
    if (typingTimer.current) clearTimeout(typingTimer.current);
  }, []);

  const stream = useEventStream({
    path: conversationId && after && focused && appActive ? dmApi.streamPath(conversationId) : null,
    query: after ? { after } : undefined,
    events: DM_STREAM_EVENTS,
    onEvent: (event, data) => {
      if (event === "messages" && Array.isArray(data)) {
        const incoming = data.filter(isDmMessage);
        if (!incoming.length) return;
        patchThread(qc, userId, (h) => ({ ...h, messages: mergeMessages(h.messages, incoming) }));
        if (incoming.some((m) => !m.isOwn)) setTyping(false);
      } else if (event === "deleted" && Array.isArray(data)) {
        // Deleted by the sender after delivery: show the placeholder in place.
        const ids = new Set(data.filter((x): x is string => typeof x === "string"));
        if (ids.size) mapThreadMessages(qc, userId, (m) => (ids.has(m.id) ? { ...m, deleted: true, body: "", imageUrl: null } : m));
      } else if (event === "gone") {
        // Declined (deleted for both): refetch, which returns an empty, conversation-less thread.
        setTyping(false);
        void qc.invalidateQueries({ queryKey: dmKeys.thread(userId) });
        void qc.invalidateQueries({ queryKey: dmKeys.lists });
      } else if (event === "seen") {
        const seen = readSeen(data);
        if (seen !== undefined) patchThread(qc, userId, (h) => ({ ...h, otherLastReadAt: seen }));
      } else if (event === "typing") {
        const typing = readTyping(data);
        if (typing !== undefined) setTyping(typing);
      }
    },
  });
  const live = sseSupported && stream.connected;

  /* real-time: poll the newest page when there's no live stream */
  useQuery({
    queryKey: dmKeys.poll(userId),
    queryFn: async ({ signal }) => {
      const latest = await dmApi.thread(userId, undefined, signal);
      applyLatest(qc, userId, latest);
      // No stream on native: the thread GET carries the typing state too.
      setTyping(latest.otherTyping === true);
      return latest.messages.length;
    },
    enabled: !!userId && query.isSuccess && focused && !live,
    refetchInterval: THREAD_POLL_MS,
    staleTime: THREAD_POLL_MS - 500,
    gcTime: 0,
  });

  /* read receipts: on open and whenever a new message from the other person shows up */
  let newestOtherId: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && !m.isOwn) {
      newestOtherId = m.id;
      break;
    }
  }
  const marked = useRef<string | null>(null);
  useEffect(() => {
    if (!conversationId || !focused || !appActive) return;
    const key = `${conversationId}:${newestOtherId ?? ""}`;
    if (marked.current === key) return;
    marked.current = key;
    dmApi
      .read(conversationId)
      .then(() => {
        for (const box of ["primary", "requests"] as const) {
          qc.setQueryData<Summary[]>(dmKeys.list(box), (old) => old?.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)));
        }
        void qc.invalidateQueries({ queryKey: dmKeys.unread });
      })
      .catch(() => {
        marked.current = null;
      });
  }, [conversationId, newestOtherId, focused, appActive, qc]);

  /* typing pings, throttled */
  const lastTypingPing = useRef(0);
  const pingTyping = useCallback(() => {
    if (!conversationId || head?.blocked) return;
    const now = Date.now();
    if (now - lastTypingPing.current < DM_TYPING_THROTTLE_MS) return;
    lastTypingPing.current = now;
    dmApi.typing(conversationId).catch(() => undefined);
  }, [conversationId, head?.blocked]);

  /* optimistic send */
  const [pending, setPending] = useState<PendingDm[]>([]);
  const updatePending = useCallback((tempId: string, patch: Partial<PendingDm>) => {
    setPending((list) => list.map((p) => (p.tempId === tempId ? { ...p, ...patch } : p)));
  }, []);

  const deliver = useCallback(
    async (p: PendingDm) => {
      try {
        let imageUrl = p.imageUrl;
        if (!imageUrl && p.image) {
          imageUrl = await uploadImage(p.image);
          updatePending(p.tempId, { imageUrl });
        }
        const res = await dmApi.send(userId, { body: p.body, imageUrl });
        // Sending accepts the sender's own side, so a reply to a request accepts it.
        patchThread(qc, userId, (h) => ({
          ...h,
          conversationId: res.conversationId,
          isAccepted: true,
          isRequest: false,
          messages: mergeMessages(h.messages, [res.message]),
        }));
        setPending((list) => list.filter((x) => x.tempId !== p.tempId));
        void qc.invalidateQueries({ queryKey: dmKeys.lists });
        void qc.invalidateQueries({ queryKey: dmKeys.unread });
      } catch (err) {
        updatePending(p.tempId, { status: "failed", error: errorMessage(err) });
        // "You can't message this member." → a block happened; refresh so the composer hides.
        if (isApiError(err) && err.status === 400) void qc.invalidateQueries({ queryKey: dmKeys.thread(userId) });
      }
    },
    [qc, userId, updatePending],
  );

  const send = useCallback(
    (body: string, image: PickedImage | null = null) => {
      const text = body.trim();
      if (!text && !image) return;
      lastTypingPing.current = 0; // the server clears the typing flag on send
      const p: PendingDm = {
        tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        body: text,
        imageUrl: null,
        image,
        createdAt: new Date().toISOString(),
        status: "sending",
      };
      setPending((list) => [...list, p]);
      void deliver(p);
    },
    [deliver],
  );

  const retry = useCallback(
    (tempId: string) => {
      const p = pending.find((x) => x.tempId === tempId);
      if (!p) return;
      const next: PendingDm = { ...p, status: "sending", error: undefined };
      updatePending(tempId, { status: "sending", error: undefined });
      void deliver(next);
    },
    [pending, deliver, updatePending],
  );

  const discard = useCallback((tempId: string) => setPending((list) => list.filter((x) => x.tempId !== tempId)), []);

  const fetchOlder = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  }, [query]);

  return {
    query,
    thread: head,
    conversationId,
    messages,
    pending,
    otherTyping,
    live,
    send,
    retry,
    discard,
    pingTyping,
    fetchOlder,
  };
}

/* ── delete own message (optimistic) ─────────────────────── */

export function useDeleteDm(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (message: ML.DmMessage) => dmApi.deleteMessage(message.id),
    onMutate: async (message) => {
      await qc.cancelQueries({ queryKey: dmKeys.thread(userId) });
      mapThreadMessages(qc, userId, (m) => (m.id === message.id ? { ...m, deleted: true, body: "", imageUrl: null } : m));
      return { message };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) mapThreadMessages(qc, userId, (m) => (m.id === ctx.message.id ? ctx.message : m));
      toast(errorMessage(err), "error");
    },
  });
}

/* ── accept / decline a request (optimistic) ─────────────── */

interface RequestVars {
  conversationId: string;
}

function snapshotLists(qc: QueryClient) {
  return {
    primary: qc.getQueryData<Summary[]>(dmKeys.list("primary")),
    requests: qc.getQueryData<Summary[]>(dmKeys.list("requests")),
  };
}

function restoreLists(qc: QueryClient, snap: ReturnType<typeof snapshotLists>) {
  qc.setQueryData(dmKeys.list("primary"), snap.primary);
  qc.setQueryData(dmKeys.list("requests"), snap.requests);
}

export function useAcceptDm(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId }: RequestVars) => dmApi.accept(conversationId),
    onMutate: async ({ conversationId }) => {
      await qc.cancelQueries({ queryKey: dmKeys.lists });
      const lists = snapshotLists(qc);
      const head = qc.getQueryData<ThreadPages>(dmKeys.thread(userId))?.pages[0];
      patchThread(qc, userId, (h) => ({ ...h, isAccepted: true, isRequest: false }));
      const row = lists.requests?.find((c) => c.id === conversationId);
      qc.setQueryData<Summary[]>(dmKeys.list("requests"), (old) => old?.filter((c) => c.id !== conversationId));
      if (row) {
        qc.setQueryData<Summary[]>(dmKeys.list("primary"), (old) =>
          old ? [{ ...row, isAccepted: true }, ...old.filter((c) => c.id !== row.id)].sort((a, b) => (a.lastMessageAt < b.lastMessageAt ? 1 : -1)) : old,
        );
      }
      return { lists, head };
    },
    onSuccess: () => toast(getT()("mobile.messages.requestAccepted", "Request accepted — it's in your chats now"), "success"),
    onError: (err, _vars, ctx) => {
      if (ctx) {
        restoreLists(qc, ctx.lists);
        const h = ctx.head;
        if (h) patchThread(qc, userId, (cur) => ({ ...cur, isAccepted: h.isAccepted, isRequest: h.isRequest }));
      }
      toast(errorMessage(err), "error");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: dmKeys.lists });
      void qc.invalidateQueries({ queryKey: dmKeys.unread });
    },
  });
}

/** Decline hard-deletes the conversation for both people (spec), so the row and the thread go away. */
export function useDeclineDm(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId }: RequestVars) => dmApi.decline(conversationId),
    onMutate: async ({ conversationId }) => {
      await qc.cancelQueries({ queryKey: dmKeys.lists });
      const lists = snapshotLists(qc);
      for (const box of ["primary", "requests"] as const) {
        qc.setQueryData<Summary[]>(dmKeys.list(box), (old) => old?.filter((c) => c.id !== conversationId));
      }
      return { lists };
    },
    onSuccess: () => {
      qc.removeQueries({ queryKey: dmKeys.thread(userId) });
      toast(getT()("mobile.messages.requestDeclined", "Request declined."), "info");
    },
    onError: (err, _vars, ctx) => {
      if (ctx) restoreLists(qc, ctx.lists);
      toast(errorMessage(err), "error");
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: dmKeys.lists });
      void qc.invalidateQueries({ queryKey: dmKeys.unread });
    },
  });
}

/* ── search my conversations ─────────────────────────────── */

/** Conversations matching the other person's name or a message's text (2+ characters, debounced by the caller). */
export function useDmSearch(q: string) {
  const term = q.trim().slice(0, 100);
  return useQuery({
    queryKey: dmKeys.search(term),
    queryFn: async ({ signal }) => (await dmApi.search(term, signal)).results,
    enabled: term.length >= 2,
    placeholderData: (prev) => prev,
    staleTime: 15_000,
  });
}

/* ── archive / mute / delete for me ──────────────────────── */

export type DmConversationAction = { kind: "archive"; archived: boolean } | { kind: "mute"; muted: boolean } | { kind: "clear" };

/**
 * Archive / unarchive, mute / unmute, or "Delete conversation" (for me only).
 * Lists, the open thread (by the other person's id) and the badge refresh afterwards.
 */
export function useDmConversationAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, action }: { conversationId: string; otherId: string; action: DmConversationAction }) => {
      if (action.kind === "archive") await dmApi.archive(conversationId, action.archived);
      else if (action.kind === "mute") await dmApi.mute(conversationId, action.muted);
      else await dmApi.clear(conversationId);
      return action;
    },
    onMutate: async ({ conversationId, otherId, action }) => {
      // Optimistic for the rows and the open thread; the refetch below settles it.
      if (action.kind === "mute") {
        for (const box of ["primary", "requests", "archived"] as const) {
          qc.setQueryData<Summary[]>(dmKeys.list(box), (old) => old?.map((c) => (c.id === conversationId ? { ...c, muted: action.muted } : c)));
        }
        patchThread(qc, otherId, (h) => ({ ...h, muted: action.muted }));
      } else {
        for (const box of ["primary", "requests", "archived"] as const) {
          qc.setQueryData<Summary[]>(dmKeys.list(box), (old) => old?.filter((c) => c.id !== conversationId));
        }
        if (action.kind === "archive") patchThread(qc, otherId, (h) => ({ ...h, archived: action.archived }));
      }
    },
    onSuccess: (action, { otherId }) => {
      const t = getT();
      if (action.kind === "clear") qc.removeQueries({ queryKey: dmKeys.thread(otherId) });
      toast(
        action.kind === "clear"
          ? t("mobile.messages.cleared", "Conversation deleted for you.")
          : action.kind === "archive"
            ? action.archived
              ? t("mobile.messages.archivedToast", "Moved to Archived.")
              : t("mobile.messages.unarchivedToast", "Moved back to your chats.")
            : action.muted
              ? t("mobile.messages.mutedToast", "Muted. No notifications from this chat.")
              : t("mobile.messages.unmutedToast", "Unmuted."),
        "success",
      );
    },
    onError: (err) => toast(errorMessage(err), "error"),
    onSettled: (_d, _e, { otherId }) => {
      void qc.invalidateQueries({ queryKey: dmKeys.lists });
      void qc.invalidateQueries({ queryKey: dmKeys.unread });
      void qc.invalidateQueries({ queryKey: ["dm", "search"] });
      void qc.invalidateQueries({ queryKey: dmKeys.thread(otherId) });
    },
  });
}
