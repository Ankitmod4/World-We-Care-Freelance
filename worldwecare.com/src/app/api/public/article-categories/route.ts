/**
 * GET /api/public/article-categories — every article category as a tile
 * (including empty ones): description, emoji, colour, published count and
 * the newest publish date. Same data as the web /articles tile grid.
 */
import { NextResponse } from "next/server";
import { listCategoryTiles } from "@/lib/articles";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ categories: await listCategoryTiles() });
}
