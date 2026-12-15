/** GET /api/user/groups/categories — active group categories with how many groups each holds. */
import { NextResponse } from "next/server";
import { listGroupCategories } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET() {
  const categories = await listGroupCategories();
  return NextResponse.json({ categories }, { headers: { "Cache-Control": "no-store" } });
}
