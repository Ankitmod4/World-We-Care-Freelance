/** PATCH update / DELETE an Education subject category (education.manage). */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { deleteCourseCategory, updateCourseCategory } from "@/lib/course-categories";
import { bodyOf } from "@/lib/education-route";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await updateCourseCategory(id, await bodyOf(request));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Update failed") }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await deleteCourseCategory(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Delete failed") }, { status: 400 });
  }
}
