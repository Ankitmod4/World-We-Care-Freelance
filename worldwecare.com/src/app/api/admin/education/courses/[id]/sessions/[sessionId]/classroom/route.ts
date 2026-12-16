/**
 * GET /api/admin/education/courses/[id]/sessions/[sessionId]/classroom → AdminClassroom.
 *     One class for the Education team (education.manage): who joined (joined, last seen, in class now,
 *     muted, removed with the reason) and the class chat, hidden messages included and marked.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { eduError } from "@/lib/education-route";
import { getClassroomAdmin } from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json(await getClassroomAdmin(id, sessionId), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
