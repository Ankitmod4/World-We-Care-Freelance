/**
 * POST   /api/user/messages/conversations/[id]/archive — move it to my Archived list.
 * DELETE /api/user/messages/conversations/[id]/archive — back to my inbox.
 * Accepted threads only (on a request, archiving would mean declining).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { setArchived } from "@/lib/dm";
import { publicError } from "@/lib/public-error";

async function handle(request: NextRequest, params: Promise<{ id: string }>, archived: boolean) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await setArchived(auth.id, id, archived);
    return NextResponse.json({ ok: true, archived });
  } catch (err) {
    const msg = publicError(err);
    return NextResponse.json({ error: msg }, { status: msg === "Conversation not found" ? 404 : 400 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(request, params, true);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(request, params, false);
}
