/**
 * POST /api/admin/education/courses/[id]/decision — { decision: approve|reject|remove|restore, reason? }.
 * reject and remove need a reason (5+ characters); the teacher (and, on remove, the students) are told.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { decideCourse } from "@/lib/courses-admin";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json(await decideCourse(auth, id, b.decision, b.reason));
  } catch (err) {
    return eduError(err);
  }
}
