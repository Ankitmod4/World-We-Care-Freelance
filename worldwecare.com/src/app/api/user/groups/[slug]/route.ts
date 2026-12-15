/** GET /api/user/groups/[slug] — the group page: about, missions (current and past), petitions, members. */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getGroupBySlug } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  const group = await getGroupBySlug(slug, viewer?.id ?? null);
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ group }, { headers: { "Cache-Control": "no-store" } });
}
