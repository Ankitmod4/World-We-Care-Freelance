/**
 * POST /api/user/articles/[id]/like — toggle a like. Idempotent by
 * state; returns the fresh count so an optimistic client can
 * reconcile if it raced.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { toggleArticleLike } from "@/lib/articles";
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
    return NextResponse.json({ ok: true, ...(await toggleArticleLike(id, auth.id, body.type)) });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Like failed") },
      { status: 400 },
    );
  }
}
