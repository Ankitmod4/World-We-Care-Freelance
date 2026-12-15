/** DELETE /api/user/groups/[slug]/petitions/[petitionId] — take it out of the group (its poster, or the group's owner/moderators). */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { removeGroupPetition } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ slug: string; petitionId: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { slug, petitionId } = await params;
  const done = await removeGroupPetition(slug, petitionId, viewer.id);
  if (!done) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
