/**
 * GET    /api/user/gratitude/[id] — one entry (APPROVED, or the viewer's own at
 *        any status; blocked authors hidden) in the wall's GratitudeItem shape.
 * DELETE /api/user/gratitude/[id] — delete own entry.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteGratitude, getGratitudeEntry } from "@/lib/gratitude";
import { getHiddenIds } from "@/lib/blocks";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const entry = await getGratitudeEntry(id, auth.id, await getHiddenIds(auth.id));
  if (!entry) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ entry });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await deleteGratitude(auth.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}
