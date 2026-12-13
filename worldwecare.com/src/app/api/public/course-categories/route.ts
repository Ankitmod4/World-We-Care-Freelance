/** GET /api/public/course-categories — active Education subject categories with published course counts. */
import { NextResponse } from "next/server";
import { listPublicCourseCategories } from "@/lib/course-categories";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ categories: await listPublicCourseCategories() });
  } catch {
    return NextResponse.json({ categories: [] });
  }
}
