/**
 * GET /api/public/gratitude-categories — active gratitude categories as tiles
 * with the number of APPROVED entries in each (empty ones included), the data
 * the web /gratitude page shows.
 */
import { NextResponse } from "next/server";
import { listCategoryTiles } from "@/lib/post-categories";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ categories: await listCategoryTiles("gratitude") });
}
