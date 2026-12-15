import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage, isApiError, sseSupported, useEventStream } from "@/lib/api";
import { useSession } from "@/features/auth";
import { getT } from "@/lib/i18n";
import { toast } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";
import { LIVE_COMMENTS_PAGE, liveApi, liveCommentsStreamPath } from "./api";

/** Query keys for the live module. Prefix ["live"] so everything can be invalidated at once. */
export const liveKeys = {
  all: ["live"] as const,
  browse: (category: string) => ["live", "browse", category] as const,
  sections: ["live", "sections"] as const,
  categories: ["live", "categories"] as const,
  mine: ["live", "mine"] as const,
  stream: (slug: string) => ["live", "stream", slug] as const,
  viewers: (slug: string) => ["live", "viewers", slug] as const,
  comments: (slug: string) => ["live", "comments", slug] as const,
  recordings: (slug: string) => ["live", "recordings", slug] as const,
};

/** Viewer poll: 10 s on the web (as the site does), a little slower on native. */
export const VIEWERS_POLL_MS = Platform.OS === "web" ? 10_000 : 15_000;
/** Native has no EventSource: poll `comments?after=` instead. */
export const COMMENTS_POLL_MS = 4_000;
/** The web refreshes Live home every 30 s. */
const BROWSE_POLL_MS = 30_000;

/* ── browse / categories / mine / watch ───────────────────── */

export function useLiveBrowse(category: string, enabled = true) {
  return useQuery({
    queryKey: liveKeys.browse(category),
    queryFn: ({ signal }) => liveApi.browse({ category: category || undefined }, signal),
    placeholderData: keepPreviousData,
    refetchInterval: BROWSE_POLL_MS,
    enabled,
  });
}

/**
 * The Live tab's "Everything": a row per category with its busiest few,
 * so a quiet category still shows when a big one is busy. Discover and
 * the home feed keep using useLiveBrowse("") for one flat list.
 */
export function useLiveSections(enabled = true) {
  return useQuery({
    queryKey: liveKeys.sections,
    queryFn: ({ signal }) => liveApi.browse({ view: "sections" }, signal),
    placeholderData: keepPreviousData,
    refetchInterval: BROWSE_POLL_MS,
    enabled,
  });
}

export const useLiveCategories = () =>
  useQuery({ queryKey: liveKeys.categories, queryFn: async () => (await liveApi.categories()).categories, staleTime: 5 * 60_000 });

export const useMyStreams = () => useQuery({ queryKey: liveKeys.mine, queryFn: liveApi.mine });

/** One stream + its HLS url. While IDLE it refetches so "Starting soon" flips to the player. */
export function useLiveStream(slug: string) {
  return useQuery({
    queryKey: liveKeys.stream(slug),
    queryFn: () => liveApi.watch(slug),
    enabled: !!slug,
    refetchInterval: (q) => (q.state.data?.stream.status === "IDLE" ? 15_000 : false),
  });
}

/**
 * Recorded segments of an ENDED broadcast (signed MP4 links, valid ~6 h —
 * refetched well before they expire).
 */
export function useLiveRecordings(slug: string, enabled: boolean) {
  return useQuery({
    queryKey: liveKeys.recordings(slug),
    queryFn: () => liveApi.recordings(slug),
    enabled: !!slug && enabled,
    staleTime: 30 * 60_000,
    refetchInterval: 60 * 60_000,
  });
}

/**
 * Polls the viewer count while the stream is LIVE. A `live: false` answer
 * while we think it's LIVE means it ended, so the stream is refetched.
 */
export function useLiveViewers(slug: string, status: L.LiveStreamStatus | undefined) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: liveKeys.viewers(slug),
    queryFn: () => liveApi.viewers(slug),
    enabled: !!slug && status === "LIVE",
    refetchInterval: VIEWERS_POLL_MS,
  });
  const ended = q.data && !q.data.live && status === "LIVE";
  useEffect(() => {
    if (ended) void qc.invalidateQueries({ queryKey: liveKeys.stream(slug) });
  }, [ended, qc, slug]);
  return q;
}

/* ── live chat ────────────────────────────────────────────── */

/** A chat row; `pending` while an optimistic send is in flight. */
export type LiveChatItem = L.LiveComment & { pending?: boolean };

const cursorOf = (c: L.LiveComment) => `${c.createdAt}|${c.id}`;

function byTime(a: L.LiveComment, b: L.LiveComment) {
  return a.createdAt === b.createdAt ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.createdAt < b.createdAt ? -1 : 1;
}

/** Merge new comments into a list, de-duplicated by id, oldest first. */
export function mergeComments(list: readonly L.LiveComment[], incoming: readonly L.LiveComment[]): L.LiveComment[] {
  if (!incoming.length) return list.slice();
  const map = new Map(list.map((c) => [c.id, c] as const));
  incoming.forEach((c) => map.set(c.id, c));
  return [...map.values()].sort(byTime);
}

function isCommentArray(v: unknown): v is L.LiveComment[] {
  return Array.isArray(v) && v.every((c) => typeof c === "object" && c !== null && typeof (c as { id?: unknown }).id === "string" && typeof (c as { createdAt?: unknown }).createdAt === "string");
}

/**
 * Live chat for one broadcast: newest 50 first, then real-time tail —
 * SSE on the web, `?after=` polling (4 s) on native while focused. Not
 * opened for ENDED streams. Send and remove are optimistic; removals by
 * others arrive as SSE `removed` events (web) or via `removedSince` (polling).
 */
export function useLiveChat(slug: string, status: L.LiveStreamStatus | undefined) {
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const base = useQuery({
    queryKey: liveKeys.comments(slug),
    queryFn: ({ signal }) => liveApi.comments(slug, { limit: LIVE_COMMENTS_PAGE }, signal),
    enabled: !!slug,
  });
  const refetch = base.refetch;
  const [pending, setPending] = useState<LiveChatItem[]>([]);
  const tailOpen = !!slug && !!base.data && !!status && status !== "ENDED";

  const comments = base.data?.comments;
  const newest = comments?.length ? cursorOf(comments[comments.length - 1] as L.LiveComment) : null;
  const newestRef = useRef<string | null>(newest);
  newestRef.current = newest;

  // Server time to ask "what was removed since?" (polling); SSE pushes `removed` itself.
  const removedSinceRef = useRef<string | null>(null);
  if (!removedSinceRef.current && base.data?.removedSince) removedSinceRef.current = base.data.removedSince;

  const dropRemoved = useCallback(
    (ids: readonly string[]) => {
      if (!ids.length) return;
      const gone = new Set(ids);
      qc.setQueryData<L.LiveCommentsResponse>(liveKeys.comments(slug), (old) =>
        old && old.comments.some((c) => gone.has(c.id)) ? { ...old, comments: old.comments.filter((c) => !gone.has(c.id)) } : old,
      );
    },
    [qc, slug],
  );

  const merge = useCallback(
    (incoming: readonly L.LiveComment[]) => {
      if (!incoming.length) return;
      qc.setQueryData<L.LiveCommentsResponse>(liveKeys.comments(slug), (old) => (old ? { ...old, comments: mergeComments(old.comments, incoming) } : old));
    },
    [qc, slug],
  );

  // SSE (web): the `after` cursor is fixed when the stream opens, so the URL
  // stays stable; reconnect duplicates are dropped by the id merge. With an
  // empty chat `after` is omitted and the server starts from its own "now"
  // (a device clock can be skewed).
  const [sseStart, setSseStart] = useState<{ after: string | null } | null>(null);
  useEffect(() => {
    if (tailOpen && !sseStart) setSseStart({ after: newestRef.current });
  }, [tailOpen, sseStart]);
  const sse = useEventStream({
    path: tailOpen && sseSupported && sseStart ? liveCommentsStreamPath(slug) : null,
    query: sseStart?.after ? { after: sseStart.after } : undefined,
    events: ["comments", "removed"],
    onEvent: (name, data) => {
      if (name === "removed") {
        if (Array.isArray(data)) dropRemoved(data.filter((x): x is string => typeof x === "string"));
      } else if (isCommentArray(data)) merge(data);
    },
  });

  // Polling (native, or web without EventSource): `?after=<newest>`, or the
  // newest page while the chat is still empty.
  useFocusEffect(
    useCallback(() => {
      if (!tailOpen || sseSupported) return;
      let stopped = false;
      const tick = async () => {
        try {
          const after = newestRef.current;
          const removedSince = removedSinceRef.current ?? undefined;
          const r = await liveApi.comments(slug, after ? { after, removedSince } : { limit: LIVE_COMMENTS_PAGE, removedSince });
          if (stopped) return;
          merge(r.comments);
          // Removals by the author or the broadcaster (not part of the `after` tail).
          if (r.removed?.length) dropRemoved(r.removed);
          if (r.removedSince) removedSinceRef.current = r.removedSince;
        } catch {
          // transient — next tick retries
        }
      };
      const timer = setInterval(() => void tick(), COMMENTS_POLL_MS);
      return () => {
        stopped = true;
        clearInterval(timer);
      };
    }, [tailOpen, slug, merge, dropRemoved]),
  );

  const send = useCallback(
    async (text: string): Promise<boolean> => {
      const body = text.trim();
      if (!body) return false;
      const temp: LiveChatItem = {
        id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        authorUserId: me?.id ?? null,
        authorName: me?.displayName ?? "You",
        authorAvatar: me?.avatarUrl ?? null,
        body,
        createdAt: new Date().toISOString(),
        isMine: true,
        canRemove: false,
        pending: true,
      };
      setPending((p) => [...p, temp]);
      try {
        const { comment } = await liveApi.postComment(slug, body);
        merge([comment]);
        return true;
      } catch (err) {
        toast(errorMessage(err), "error");
        // "This broadcast has ended." → the chat is read-only now.
        if (isApiError(err) && err.status === 400) void qc.invalidateQueries({ queryKey: liveKeys.stream(slug) });
        void refetch();
        return false;
      } finally {
        setPending((p) => p.filter((c) => c.id !== temp.id));
      }
    },
    [slug, me?.id, me?.displayName, me?.avatarUrl, merge, qc, refetch],
  );

  const remove = useCallback(
    async (id: string) => {
      const key = liveKeys.comments(slug);
      const before = qc.getQueryData<L.LiveCommentsResponse>(key);
      qc.setQueryData<L.LiveCommentsResponse>(key, (old) => (old ? { ...old, comments: old.comments.filter((c) => c.id !== id) } : old));
      try {
        await liveApi.removeComment(slug, id);
      } catch (err) {
        // 404 = already gone (or not allowed): keep it hidden either way.
        if (isApiError(err) && err.status === 404) return;
        if (before) qc.setQueryData(key, before);
        toast(errorMessage(err), "error");
      }
    },
    [qc, slug],
  );

  const items = useMemo<LiveChatItem[]>(() => [...(comments ?? []), ...pending], [comments, pending]);

  return {
    items,
    canPost: base.data?.canPost ?? false,
    isPending: base.isPending,
    isError: base.isError,
    error: base.error,
    refetch: base.refetch,
    isRefetching: base.isRefetching,
    /** True when new comments arrive in real time (SSE connected or polling). */
    realtime: tailOpen && (sseSupported ? sse.connected : true),
    send,
    remove,
  };
}

/* ── helpers ──────────────────────────────────────────────── */

/** Normalises an API colour (#rgb or #rrggbb) to #rrggbb so `alpha()` can suffix it. */
export function safeHex(c: string | null | undefined): string | null {
  if (!c) return null;
  const s = c.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
  return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : null;
}

/** "14 watching" / "1 watching". */
export const watchingLabel = (n: number) => {
  const t = getT();
  return t("mobile.live.watchingCount", "{count} watching", { count: t.number(n) });
};
