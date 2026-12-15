/**
 * GET /api/user/groups/[slug]/members — owner and moderators first, then by join date.
 * For the owner and moderators also: who they may remove, and removed members.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { listGroupMembers } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  const list = await listGroupMembers(slug, viewer?.id ?? null);
  if (!list) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(list, { headers: { "Cache-Control": "no-store" } });
}
