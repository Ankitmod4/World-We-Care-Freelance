/**
 * GET /api/user/articles — the public magazine feed (published only).
 * A signed-in viewer also gets `saved` on every card (bookmark state for the
 * app's list cards); signed-out callers never see the field.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/user-auth";
import { listPublishedArticles, listReaderCategories } from "@/lib/articles";
import { pageParam, sizeParam } from "@/lib/query-params";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const [feed, categories, viewer] = await Promise.all([
    listPublishedArticles({
      categorySlug: sp.get("category") ?? undefined,
      q: sp.get("q") ?? undefined,
      page: pageParam(sp) ?? 1,
      perPage: sizeParam(sp, "perPage") ?? 12,
    }),
    listReaderCategories(),
    getCurrentUser(),
  ]);
  if (!viewer || feed.articles.length === 0) return NextResponse.json({ ...feed, categories });

  // One query for the whole page rather than a lookup per card.
  const saves = await prisma.articleSave.findMany({
    where: { userId: viewer.id, articleId: { in: feed.articles.map((a) => a.id) } },
    select: { articleId: true },
  });
  const savedIds = new Set(saves.map((s) => s.articleId));
  const articles = feed.articles.map((a) => ({ ...a, saved: savedIds.has(a.id) }));
  return NextResponse.json({ ...feed, articles, categories });
}
