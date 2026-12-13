/** GET /api/admin/education/courses/[id] → { item, teacherVerification, sessions, enrollments, history, actions }. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getCourseAdmin } from "@/lib/courses-admin";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await getCourseAdmin(id));
  } catch (err) {
    return eduError(err);
  }
}
