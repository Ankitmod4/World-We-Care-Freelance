/**
 * GET    /api/user/posts/[id] — one published post (the /post/[id] permalink,
 *        notification target) in the feed's FeedPost shape. 404 otherwise.
 * PATCH  /api/user/posts/[id] — { body } the author edits the text of
 *        their own published post. Returns { ok, post } (FeedPost).
 * DELETE /api/user/posts/[id] — the author removes their own post.
 *        403 if the caller isn't the author; 404 if it's already gone.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deletePost, editPost } from "@/lib/posts-write";
import { getPost } from "@/lib/posts-feed";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const post = await getPost(auth.id, id);
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  return NextResponse.json({ post });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { body?: unknown };
  if (typeof b.body !== "string") {
    return NextResponse.json({ error: "Body is required" }, { status: 400 });
  }
  try {
    await editPost(auth.id, id, b.body);
    const post = await getPost(auth.id, id);
    if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
    return NextResponse.json({ ok: true, post });
  } catch (err) {
    const msg = publicError(err, "Edit failed");
    const status = msg === "Post not found" ? 404 : msg === "Not your post" ? 403 : 400;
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
    await deletePost(auth.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = publicError(err, "Delete failed");
    const status = msg === "Post not found" ? 404 : msg === "Not your post" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
