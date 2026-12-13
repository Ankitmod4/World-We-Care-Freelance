/** POST /api/user/education/courses/[id]/enroll — enrol. DELETE — leave the course. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { enroll, leaveCourse } from "@/lib/courses";
import { eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "react");
  if (slow) return slow;
  const { id } = await params;
  try {
    return NextResponse.json({ item: await enroll(id, auth) });
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ item: await leaveCourse(id, auth.id) });
  } catch (err) {
    return eduError(err);
  }
}
