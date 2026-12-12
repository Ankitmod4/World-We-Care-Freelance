/**
 * GET    /api/user/confessions/[id] → { item } (live, or your own at any status)
 * PATCH  /api/user/confessions/[id] — { body?, categoryId? } your own, while
 *        waiting or live. New text is checked again and may be held.
 * DELETE /api/user/confessions/[id] — your own.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteConfession, getConfession, updateConfession } from "@/lib/confessions";
import { getHiddenIds } from "@/lib/blocks";
import { validCategoryId } from "@/lib/post-categories";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const item = await getConfession(id, auth.id, await getHiddenIds(auth.id));
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ item });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "post");
  if (slow) return slow;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const categoryGiven = "categoryId" in b;
    const item = await updateConfession(auth.id, id, {
      body: b.body,
      categoryGiven,
      categoryId: categoryGiven ? await validCategoryId("confession", b.categoryId) : null,
    });
    return NextResponse.json({ item });
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await deleteConfession(auth.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}
