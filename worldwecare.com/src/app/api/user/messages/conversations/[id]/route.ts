/**
 * DELETE /api/user/messages/conversations/[id] — "Delete conversation"
 * for me: the messages so far are hidden from me and the thread leaves
 * my lists until a new message arrives. The other person keeps theirs.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { clearConversation } from "@/lib/dm";
import { publicError } from "@/lib/public-error";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await clearConversation(auth.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = publicError(err);
    return NextResponse.json({ error: msg }, { status: msg === "Conversation not found" ? 404 : 400 });
  }
}
