/**
 * GET /api/user/groups/[slug]/petition-choices?q=&petition=
 * Live petitions a member can post into the group: their own first, then
 * others. `petition` (a slug) is returned as `selected` when it can be posted.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { petitionChoices } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { slug } = await params;
  const sp = request.nextUrl.searchParams;
  const list = await petitionChoices({ slug, userId: viewer.id, q: sp.get("q"), selected: sp.get("petition") });
  if (!list) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(list, { headers: { "Cache-Control": "no-store" } });
}
