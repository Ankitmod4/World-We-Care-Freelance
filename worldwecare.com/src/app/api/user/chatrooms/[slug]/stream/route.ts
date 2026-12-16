/**
 * GET /api/user/chatrooms/[slug]/stream — Server-Sent Events.
 *
 * One long-lived connection per open room. Every 2.5s we:
 *   1. push messages newer than the cursor            → event: messages
 *   2. re-fingerprint the messages this connection is tracking (the
 *      room's newest ~100 when it opened, plus everything since) and
 *      push what changed:
 *        still visible to the viewer (edit, reaction, pin, approval,
 *        restore)                                        → event: updated
 *        gone for the viewer (own delete, moderator / admin removal,
 *        hard delete)                                    → event: deleted
 * A heartbeat comment goes out on quiet cycles. Polling-inside-SSE
 * (same approach as the admin bell) — good enough for near-real-time
 * without a pub/sub bus.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import {
  getRoomForUser,
  latestMessageSignatures,
  listMessages,
  messageSignaturesFor,
  messagesForViewer,
  newMessageSignatures,
} from "@/lib/chat-user";
import { getBlockedIds } from "@/lib/blocks";
import { canUseRoom } from "@/lib/chat-user";
import { streamGuard } from "@/lib/stream-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const POLL_MS = 2500;
const HEARTBEAT_MS = 20_000;
/** How many messages a connection watches for changes. */
const WATCH_WINDOW = 100;
const WATCH_MAX = 150;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { slug } = await params;
  const room = await getRoomForUser({ viewerId: auth.id, slug });
  if (!room) return NextResponse.json({ error: "Room not found" }, { status: 404 });
  if (!room.canRead) return NextResponse.json({ error: "Locked" }, { status: 403 });

  const sp = new URL(request.url).searchParams;
  // A (createdAt, id) cursor string, not a Date. Resuming from a bare
  // timestamp is what let a message sharing the boundary millisecond
  // slip past the poll and never arrive — see @/lib/cursor.
  let cursor = sp.get("after") ?? new Date().toISOString();
  const blockedIds = await getBlockedIds(auth.id);
  const moderator = room.isModerator;
  const allowed = streamGuard({ userId: auth.id, extra: () => canUseRoom(auth.id, room.id) });
  const encoder = new TextEncoder();

  // Fingerprints of what this connection watches, oldest first.
  const initial = await latestMessageSignatures(room.id, WATCH_WINDOW);
  const known = initial.sigs;
  let trackCursor = initial.cursor;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let cancelled = false;
      let lastBeat = Date.now();
      const send = (event: string, data: unknown) => {
        if (cancelled) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          lastBeat = Date.now();
        } catch {
          cancelled = true;
        }
      };

      const trackChanges = async (emitted: Set<string>) => {
        // Start watching rows created since the last tick (any status —
        // someone else's PENDING message may be approved later).
        const fresh = await newMessageSignatures(room.id, trackCursor);
        trackCursor = fresh.cursor;
        for (const [id, sig] of fresh.sigs) {
          // A published row the `messages` step didn't deliver (a race
          // with the cursor) gets a blank print so it goes out as `updated`.
          known.set(id, !emitted.has(id) && fresh.statuses.get(id) === "PUBLISHED" ? "" : sig);
        }
        while (known.size > WATCH_MAX) {
          const oldest = known.keys().next().value;
          if (oldest === undefined) break;
          known.delete(oldest);
        }

        const ids = [...known.keys()];
        const now = await messageSignaturesFor(room.id, ids);
        const changed: string[] = [];
        const gone: string[] = [];
        for (const id of ids) {
          const sig = now.get(id);
          if (sig === undefined) {
            gone.push(id);
            known.delete(id);
          } else if (sig !== known.get(id)) {
            changed.push(id);
            known.set(id, sig);
          }
        }
        if (changed.length) {
          const view = await messagesForViewer({ roomId: room.id, viewerId: auth.id, ids: changed, blockedIds, moderator });
          if (view.updated.length) send("updated", view.updated);
          gone.push(...view.deleted);
        }
        if (gone.length) send("deleted", gone);
      };

      const tick = async () => {
        if (cancelled) return;
        if (!(await allowed())) {
          // Banned, signed out everywhere, or lost access since this opened.
          cancelled = true;
          try { controller.close(); } catch { /* already closed */ }
          return;
        }
        try {
          const page = await listMessages({
            roomId: room.id,
            viewerId: auth.id,
            after: cursor,
            blockedIds,
            moderator,
          });
          if (page.items.length > 0) {
            send("messages", page.items);
            // From the library, which knows the id of the row it
            // stopped on. Re-deriving this from the last item's
            // timestamp is exactly the bug.
            cursor = page.afterCursor ?? cursor;
          }
          await trackChanges(new Set(page.items.map((m) => m.id)));
          if (Date.now() - lastBeat > HEARTBEAT_MS) {
            try {
              controller.enqueue(encoder.encode(": ping\n\n"));
            } catch {
              cancelled = true;
            }
            lastBeat = Date.now();
          }
        } catch {
          /* transient — try again next tick */
        }
        if (!cancelled) setTimeout(tick, POLL_MS);
      };
      request.signal.addEventListener("abort", () => {
        cancelled = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
      void tick();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
