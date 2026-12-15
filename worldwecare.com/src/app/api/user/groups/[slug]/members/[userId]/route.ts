/**
 * DELETE /api/user/groups/[slug]/members/[userId] — the owner or a moderator
 * removes a member. Every petition that member posted leaves the group too,
 * and they can't rejoin until let back in (lib/groups.ts, rule 7).
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { removeMember } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ slug: string; userId: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { slug, userId } = await params;
  const result = await removeMember(slug, userId, viewer.id);
  if (result.ok) return NextResponse.json(result);
  const messages = {
    NOT_FOUND: "This group isn't available.",
    NOT_MEMBER: "They're not in this group any more.",
    FORBIDDEN: "Only the group's owner and moderators can remove members.",
  };
  const status = result.error === "FORBIDDEN" ? 403 : 404;
  return NextResponse.json({ error: messages[result.error], code: result.error }, { status });
}
