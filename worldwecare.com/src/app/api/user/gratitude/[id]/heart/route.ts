/** POST /api/user/gratitude/[id]/heart — toggle "grateful too". */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { toggleHeart } from "@/lib/gratitude";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "react");
  if (slow) return slow;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { type?: unknown };
  try {
    const res = await toggleHeart(auth.id, id, body.type);
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}
