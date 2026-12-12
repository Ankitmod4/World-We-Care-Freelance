/**
 * GET /api/public/confession-categories — active confession categories as tiles
 * with the number of APPROVED confessions in each (empty ones included), the data
 * the web /confessions page shows.
 */
import { NextResponse } from "next/server";
import { listCategoryTiles } from "@/lib/post-categories";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ categories: await listCategoryTiles("confession") });
}
