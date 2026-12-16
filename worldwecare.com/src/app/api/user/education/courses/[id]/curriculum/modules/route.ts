/** POST /api/user/education/courses/[id]/curriculum/modules { title, summary? } → { curriculum } (201), the teacher. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { createModule } from "@/lib/course-curriculum";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ curriculum: await createModule((await params).id, auth.id, await bodyOf(request)) }, { status: 201 });
  } catch (err) {
    return eduError(err);
  }
}
