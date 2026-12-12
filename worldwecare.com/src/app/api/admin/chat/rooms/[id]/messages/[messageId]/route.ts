/** PATCH moderate (approve/remove/restore/pin/unpin) · DELETE hard-delete. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { hardDeleteMessage, moderateMessage } from "@/lib/chat-admin";
import { publicError } from "@/lib/public-error";
import { logAdminAction } from "@/lib/admin-action-log";
import { prisma } from "@/lib/db";

const ACTIONS = ["approve", "remove", "restore", "pin", "unpin"] as const;
type Action = (typeof ACTIONS)[number];

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; messageId: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id: roomId, messageId } = await params;
  const b = (await request.json().catch(() => ({}))) as { action?: unknown; reason?: unknown };
  if (typeof b.action !== "string" || !ACTIONS.includes(b.action as Action)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }
  try {
    const reason = typeof b.reason === "string" ? b.reason : undefined;
    await moderateMessage(messageId, b.action as Action, reason);
    const msg = await prisma.chatMessage.findUnique({ where: { id: messageId }, select: { authorId: true } });
    await logAdminAction({
      adminId: auth.id,
      action: "CHAT_MESSAGE_MODERATED",
      targetUserId: msg?.authorId ?? null,
      reason,
      meta: { roomId, messageId, action: b.action as string },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Action failed") }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; messageId: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id: roomId, messageId } = await params;
  // Read the author first: after the delete there is nothing to read.
  const msg = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: { authorId: true, body: true },
  });
  try {
    await hardDeleteMessage(messageId);
    await logAdminAction({
      adminId: auth.id,
      action: "CHAT_MESSAGE_DELETED",
      targetUserId: msg?.authorId ?? null,
      // Kept so "what did it say?" can still be answered later.
      meta: { roomId, messageId, body: msg?.body?.slice(0, 2000) ?? null },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Delete failed") }, { status: 400 });
  }
}
