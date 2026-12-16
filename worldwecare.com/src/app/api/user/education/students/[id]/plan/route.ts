/** PUT /api/user/education/students/[id]/plan { goals?, subjects?, hoursPerWeek?, notes?, shared? } → the report (shared alone flips "Let this child's teachers see the plan"). A homeschooling plan, kept by the parent. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { saveLearningPlan } from "@/lib/learning-progress";

export const dynamic = "force-dynamic";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await saveLearningPlan(auth.id, (await params).id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
