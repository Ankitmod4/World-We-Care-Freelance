/**
 * GET  /api/admin/education/teacher-profiles/[userId] → one teacher's profile
 *      for the Education team: what is live, what changed (if waiting), the
 *      verification, course counts and the review history.
 * POST { decision: "approve" | "revert", reason? (revert: 5+ characters, the
 *      teacher reads it), changedAt? (the version on screen) } → the same.
 *      "approve" = Looks fine; "revert" = Put it back (restores the earlier
 *      version and tells the teacher). 409 when someone already decided or
 *      the teacher changed it again.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { decideTeacherProfile, getTeacherProfileReview } from "@/lib/teacher-profile-review";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await getTeacherProfileReview((await params).userId), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await decideTeacherProfile(auth, (await params).userId, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
