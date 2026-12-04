/**
 * POST /api/admin/article-comments/[id] — { action: "remove" | "restore", reason? }
 * Soft-removes or restores an article comment and keeps the article's commentCount in sync.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { setArticleCommentStatus } from "@/lib/articles-admin";
import { prisma } from "@/lib/db";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { action?: unknown; reason?: unknown };
  if (b.action !== "remove" && b.action !== "restore") {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  const exists = await prisma.articleComment.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  try {
    const status = b.action === "remove" ? "REMOVED" : "PUBLISHED";
    const comment = await setArticleCommentStatus(id, status, typeof b.reason === "string" ? b.reason : null);
    const article = await prisma.article.findUnique({ where: { id: comment.articleId }, select: { commentCount: true } });
    return NextResponse.json({ ok: true, status: comment.status, commentCount: article?.commentCount ?? 0 });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Could not update the comment") }, { status: 400 });
  }
}
