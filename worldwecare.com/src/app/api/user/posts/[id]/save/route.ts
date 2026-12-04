/**
 * POST /api/user/posts/[id]/save — toggle a save. Same shape as
 * like: idempotent, returns fresh count + new state.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { toggleSave } from "@/lib/posts-feed";
import { publicError } from "@/lib/public-error";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const res = await toggleSave(auth.id, id);
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const msg = publicError(err, "Save failed");
    const status = msg === "Post not found" ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
