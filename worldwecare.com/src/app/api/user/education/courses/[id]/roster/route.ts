/** GET /api/user/education/courses/[id]/roster — the teacher's list of students. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listRoster } from "@/lib/courses";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ students: await listRoster(id, auth.id) });
  } catch (err) {
    return eduError(err);
  }
}
