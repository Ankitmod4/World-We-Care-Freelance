/**
 * POST   /api/user/messages/conversations/[id]/mute — no push or pop-up for this thread.
 * DELETE /api/user/messages/conversations/[id]/mute — unmute.
 * A muted thread still counts as unread.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { setMuted } from "@/lib/dm";
import { publicError } from "@/lib/public-error";

async function handle(request: NextRequest, params: Promise<{ id: string }>, muted: boolean) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await setMuted(auth.id, id, muted);
    return NextResponse.json({ ok: true, muted });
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
