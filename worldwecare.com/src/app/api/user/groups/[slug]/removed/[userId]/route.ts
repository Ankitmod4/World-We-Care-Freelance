/** DELETE /api/user/groups/[slug]/removed/[userId] — let a removed member join again (owner or moderators). */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { restoreMember } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ slug: string; userId: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { slug, userId } = await params;
  const done = await restoreMember(slug, userId, viewer.id);
  if (!done) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
