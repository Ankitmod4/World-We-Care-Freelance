/**
 * GET    /api/user/education/courses/[id] (id or slug) → { item }. Public when published; drafts for their teacher.
 * PATCH  — the teacher edits (same fields as POST).
 * DELETE — the teacher deletes a course that was never published and has no students.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { deleteCourse, getCourse, updateCourse } from "@/lib/courses";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  const item = await getCourse(id, viewer?.id ?? null);
  if (!item) return NextResponse.json({ error: "That course isn't available." }, { status: 404 });
  return NextResponse.json({ item });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ item: await updateCourse(id, auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    await deleteCourse(id, auth.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return eduError(err);
  }
}
