/**
 * GET  /api/user/education/courses/[id]/assignments → { role, course, limits, items }. The teacher and enrolled learners.
 * POST (teacher) { kind: "ASSIGNMENT" | "QUIZ", title, instructions?, dueAt?, sessionId?, maxPoints?, allowFile?,
 *      questions?: [{ prompt, options: string[], answer: index }] } → 201 { item }. Enrolled learners are told.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";
import { createAssignment, listAssignments } from "@/lib/course-assignments";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await listAssignments((await params).id, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  try {
    return NextResponse.json({ item: await createAssignment((await params).id, auth.id, await bodyOf(request)) }, { status: 201 });
  } catch (err) {
    return eduError(err);
  }
}
