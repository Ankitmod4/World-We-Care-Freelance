/** POST /api/user/messages/conversations/[id]/read */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { markRead } from "@/lib/dm";
import { publicError } from "@/lib/public-error";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await markRead(auth.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}
