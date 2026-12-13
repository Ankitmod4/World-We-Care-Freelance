/** POST /api/user/education/courses/[id]/sessions — the teacher adds a class: { title, description?, startsAt (ISO), durationMin }. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { addSession } from "@/lib/courses";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ item: await addSession(id, auth.id, await bodyOf(request)) }, { status: 201 });
  } catch (err) {
    return eduError(err);
  }
}
