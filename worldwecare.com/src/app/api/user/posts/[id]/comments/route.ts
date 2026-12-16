/**
 * GET  /api/user/posts/[id]/comments — cursor-paginated thread.
 * POST /api/user/posts/[id]/comments — add a comment (auth required).
 *      { body, isAnonymous?, parentId? } — `parentId` makes it a reply
 *      (one level: a reply to a reply goes under the top-level comment).
 *
 * GET pages top-level comments, newest first; each carries `replies`
 * (the visible ones, oldest first) and `replyCount`.
 *
 * GET is public (anonymous readers can see the thread); POST needs a
 * signed-in user. Response shapes mirror the feed: { items, nextCursor }
 * for GET, { ok, comment } for POST.
 */

import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { createComment, listComments } from "@/lib/comments";
import { getHiddenIds } from "@/lib/blocks";
import { publicError } from "@/lib/public-error";
import { sizeParam } from "@/lib/query-params";
import { tooFast } from "@/lib/spam-guard";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const viewer = await getCurrentUser();
  const { id } = await params;
  const sp = new URL(request.url).searchParams;
  const cursor = sp.get("cursor") ?? undefined;
  const limit = sizeParam(sp, "limit");

  const page = await listComments({
    postId: id,
    viewerId: viewer?.id ?? null,
    cursor: cursor || null,
    limit,
    blockedIds: viewer ? await getHiddenIds(viewer.id) : [],
  });
  return NextResponse.json(page);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  const { id } = await params;

  const body = (await request.json().catch(() => ({}))) as {
    body?: unknown;
    isAnonymous?: unknown;
    parentId?: unknown;
  };
  if (typeof body.body !== "string") {
    return NextResponse.json({ error: "Body is required" }, { status: 400 });
  }

  try {
    const comment = await createComment({
      postId: id,
      authorId: auth.id,
      body: body.body,
      isAnonymous: body.isAnonymous === true,
      parentId: typeof body.parentId === "string" && body.parentId ? body.parentId : null,
    });
    return NextResponse.json({ ok: true, comment }, { status: 201 });
  } catch (err) {
    const msg = publicError(err, "Comment failed");
    const status = msg === "Post not found" || msg === "That comment is no longer there." ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
