/**
 * POST   /api/user/groups/[slug]/join — join.
 * DELETE /api/user/groups/[slug]/join — leave (not for the group's creator).
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { setMembership } from "@/lib/groups";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

async function handle(params: Promise<{ slug: string }>, want: boolean) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const slow = tooFast(viewer.id, "react");
  if (slow) return slow;
  const { slug } = await params;
  try {
    return NextResponse.json(await setMembership(slug, viewer.id, want));
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't update your membership.") }, { status: 400 });
  }
}

export async function POST(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  return handle(params, true);
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  return handle(params, false);
}
