/**
 * GET /api/user/messages/conversations/[id]/stream — SSE for one thread.
 *
 * Polls every 2s for:
 *   new messages after the cursor                 → event: messages
 *   messages deleted after they were delivered    → event: deleted  (string[] of ids)
 *   the other side's read position                → event: seen
 *   the other side's typing state                 → event: typing
 *   the conversation disappearing (declined)      → event: gone, then the stream closes
 *
 * `after` is a "<iso>|<id>" cursor (tie-safe; a bare ISO still works).
 * An unknown conversation, or one the viewer isn't in, is a JSON 404
 * before any stream is opened.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { streamGuard } from "@/lib/stream-guard";
import { isParticipant, pollThread } from "@/lib/dm";
import { parseCursor, type Cursor } from "@/lib/cursor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const POLL_MS = 2000;
const HEARTBEAT_MS = 20_000;

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  if (!(await isParticipant(auth.id, id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const allowed = streamGuard({ userId: auth.id, extra: () => isParticipant(auth.id, id) });
  const sp = new URL(request.url).searchParams;
  let cursor: Cursor = parseCursor(sp.get("after")) ?? { at: new Date(), id: null };
  // Deletions are reported from the moment the stream opens; a client
  // that reconnects refetches the thread for anything older.
  let deletedSince = new Date();
  let lastReadSent = "";
  let lastTyping = false;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let cancelled = false;
      let lastBeat = Date.now();
      const close = () => {
        cancelled = true;
        try { controller.close(); } catch { /* already closed */ }
      };
      const send = (event: string, data: unknown) => {
        if (cancelled) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          lastBeat = Date.now();
        } catch {
          cancelled = true;
        }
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
          const res = await pollThread(auth.id, id, cursor, deletedSince);
          if (res === null) {
            // Declined (deleted for both people) mid-stream: say so and hang up.
            send("gone", { conversationId: id });
            close();
            return;
          }
          if (res.messages.length > 0) {
            send("messages", res.messages);
            cursor = parseCursor(res.cursor) ?? cursor;
          }
          if (res.deletedIds.length > 0) send("deleted", res.deletedIds);
          deletedSince = res.deletedUpTo;
          const readStr = res.otherLastReadAt ?? "";
          if (readStr !== lastReadSent) {
            lastReadSent = readStr;
            send("seen", { otherLastReadAt: res.otherLastReadAt });
          }
          if (res.otherTyping !== lastTyping) {
            lastTyping = res.otherTyping;
            send("typing", { typing: res.otherTyping });
          }
          if (Date.now() - lastBeat > HEARTBEAT_MS) {
            try { controller.enqueue(encoder.encode(": ping\n\n")); } catch { cancelled = true; }
            lastBeat = Date.now();
          }
        } catch {
          /* keep the stream alive on transient errors */
        }
        if (!cancelled) setTimeout(tick, POLL_MS);
      };
      void tick();
      request.signal.addEventListener("abort", close);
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
