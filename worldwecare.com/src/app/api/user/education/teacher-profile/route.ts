/**
 * GET /api/user/education/teacher-profile — my teacher status and public profile (for editing).
 * PUT — verified teachers: { headline, bio?, subjects?, languages?, timezone? (IANA), website? }.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getMyTeacherProfile, saveMyTeacherProfile } from "@/lib/teachers";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await getMyTeacherProfile(auth.id));
}

export async function PUT(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await saveMyTeacherProfile(auth.id, await bodyOf(request)));
  } catch (err) {
    return eduError(err);
  }
}
