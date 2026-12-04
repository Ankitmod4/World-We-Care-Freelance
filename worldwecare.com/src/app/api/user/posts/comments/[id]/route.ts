/**
 * PATCH  /api/user/posts/comments/[id] — { body } the author edits
 *        their own comment. Returns { ok, comment } (FeedComment).
 * DELETE /api/user/posts/comments/[id] — the author removes their
 *        own comment. 403 if the caller isn't the author; 404 if gone.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteComment, editComment } from "@/lib/comments";
import { publicError } from "@/lib/public-error";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { body?: unknown };
  if (typeof b.body !== "string") {
    return NextResponse.json({ error: "Body is required" }, { status: 400 });
  }
  try {
    const comment = await editComment(auth.id, id, b.body);
    return NextResponse.json({ ok: true, comment });
  } catch (err) {
    const msg = publicError(err, "Edit failed");
    const status = msg === "Comment not found" ? 404 : msg === "Not your comment" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await deleteComment(auth.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = publicError(err, "Delete failed");
    const status = msg === "Comment not found" ? 404 : msg === "Not your comment" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
