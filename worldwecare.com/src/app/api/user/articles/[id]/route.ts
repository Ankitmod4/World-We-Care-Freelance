/**
 * GET /api/user/articles/[slug] — the article reader for the app (was web-only).
 * Same rules as the /articles/[slug] page: PUBLISHED only, viewer flags when
 * signed in, related articles, and a view is counted.
 * (The folder is [id] because the sibling like/save/comments routes take the id;
 * this GET takes the article's slug.)
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getPublishedArticle, listRelatedArticles, recordArticleView } from "@/lib/articles";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = await params;
  const viewer = await getCurrentUser();
  const article = await getPublishedArticle(slug, viewer?.id ?? null);
  if (!article) return NextResponse.json({ error: "Not found" }, { status: 404 });
  void recordArticleView(article.id);
  const related = await listRelatedArticles(article.id, article.category?.id ?? null, 3);
  return NextResponse.json({ article, related });
}
