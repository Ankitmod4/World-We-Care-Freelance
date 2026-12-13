/** POST /api/user/education/courses/[id]/submit — the teacher sends a draft (or a course sent back) for review. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { submitCourse } from "@/lib/courses";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ item: await submitCourse(id, auth.id) });
  } catch (err) {
    return eduError(err);
  }
}
