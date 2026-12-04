/** POST /api/user/follow — { userId, follow?: boolean } (follow by default; follow:false unfollows). */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { followUser, unfollowUser } from "@/lib/follows";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "react");
  if (slow) return slow;
  const b = (await request.json().catch(() => ({}))) as { userId?: unknown; follow?: unknown };
  if (typeof b.userId !== "string" || !b.userId) {
    return NextResponse.json({ error: "userId required" }, { status: 400 });
  }
  try {
    if (b.follow === false) await unfollowUser(auth.id, b.userId);
    else await followUser(auth.id, b.userId, auth.displayName);
    return NextResponse.json({ ok: true, following: b.follow !== false });
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}
