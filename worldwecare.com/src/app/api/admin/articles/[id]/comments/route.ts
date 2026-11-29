/** GET an article's comments for moderation (admin) — newest first, removed ones included. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listArticleComments } from "@/lib/articles-admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const rows = await listArticleComments(id);
  // Admins see the real author even on anonymous comments (as with clip comments).
  const comments = rows.map((c) => ({
    id: c.id,
    parentId: c.parentId,
    authorId: c.authorId,
    authorName: c.authorNameSnapshot,
    authorAvatar: c.authorAvatarSnapshot,
    body: c.body,
    isAnonymous: c.isAnonymous,
    status: c.status,
    removedReason: c.removedReason,
    likeCount: c.likeCount,
    createdAt: c.createdAt,
  }));
  return NextResponse.json({ comments });
}
