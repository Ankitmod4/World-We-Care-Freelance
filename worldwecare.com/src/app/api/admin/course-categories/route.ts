/** GET list / POST create Education subject categories (education.manage). */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { createCourseCategory, listAdminCourseCategories } from "@/lib/course-categories";
import { bodyOf } from "@/lib/education-route";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ categories: await listAdminCourseCategories() });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    const cat = await createCourseCategory(await bodyOf(request));
    return NextResponse.json({ ok: true, id: cat.id }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Create failed") }, { status: 400 });
  }
}
