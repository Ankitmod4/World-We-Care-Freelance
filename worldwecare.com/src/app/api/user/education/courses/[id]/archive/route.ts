/** POST /api/user/education/courses/[id]/archive — { archived: boolean }. Take a published course off the catalogue, or put it back. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { setCourseArchived } from "@/lib/courses";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json({ item: await setCourseArchived(id, auth.id, b.archived !== false) });
  } catch (err) {
    return eduError(err);
  }
}
