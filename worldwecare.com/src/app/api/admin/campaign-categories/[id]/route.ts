/** PATCH update / DELETE a campaign category (admin). */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { deleteCauseCategory, updateCauseCategory } from "@/lib/cause-categories-admin";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    await updateCauseCategory("campaign", id, {
      name: typeof b.name === "string" ? b.name : undefined,
      // undefined = leave it; an explicit null clears it.
      description: b.description === undefined ? undefined : (b.description as string | null),
      emoji: b.emoji === undefined ? undefined : (b.emoji as string | null),
      color: b.color === undefined ? undefined : (b.color as string | null),
      sortOrder: typeof b.sortOrder === "number" ? b.sortOrder : undefined,
      isActive: typeof b.isActive === "boolean" ? b.isActive : undefined,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Update failed") }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await deleteCauseCategory("campaign", id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Delete failed") }, { status: 400 });
  }
}
