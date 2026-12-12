/** DELETE /api/user/confessions/comments/[commentId] — your own comment; its replies go with it. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteOwnConfessionComment } from "@/lib/confession-comments";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { commentId } = await params;
  try {
    return NextResponse.json(await deleteOwnConfessionComment(commentId, auth.id));
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't delete that.") }, { status: 400 });
  }
}
