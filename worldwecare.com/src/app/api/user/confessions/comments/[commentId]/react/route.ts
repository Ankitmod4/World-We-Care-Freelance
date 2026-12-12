/** POST /api/user/confessions/comments/[commentId]/react — { type? } on a comment. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { toggleConfessionCommentReaction } from "@/lib/confession-comments";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "react");
  if (slow) return slow;
  const { commentId } = await params;
  const body = (await request.json().catch(() => ({}))) as { type?: unknown };
  try {
    return NextResponse.json(await toggleConfessionCommentReaction(commentId, auth.id, body.type));
  } catch (err) {
    const msg = publicError(err, "Couldn't update that.");
    return NextResponse.json({ error: msg }, { status: msg === "Comment not found" ? 404 : 400 });
  }
}
