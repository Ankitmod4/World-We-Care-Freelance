/** PATCH update / DELETE a live-stream category. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { cavalryFieldsFromBody, deleteCategory, updateCategory } from "@/lib/live-categories";
import { publicError } from "@/lib/public-error";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    await updateCategory(id, {
      name: typeof b.name === "string" ? b.name : undefined,
      // `undefined` means "leave it"; an explicit null clears it. The
      // distinction matters for the optional emoji and colour fields.
      description: b.description === undefined ? undefined : (b.description as string | null),
      emoji: b.emoji === undefined ? undefined : (b.emoji as string | null),
      color: b.color === undefined ? undefined : (b.color as string | null),
      sortOrder: typeof b.sortOrder === "number" ? b.sortOrder : undefined,
      isActive: typeof b.isActive === "boolean" ? b.isActive : undefined,
      ...cavalryFieldsFromBody(b),
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Update failed") },
      { status: 400 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await deleteCategory(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Delete failed") },
      { status: 400 },
    );
  }
}
