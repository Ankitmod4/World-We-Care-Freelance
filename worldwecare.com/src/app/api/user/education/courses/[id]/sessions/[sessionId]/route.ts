/**
 * PATCH /api/user/education/courses/[id]/sessions/[sessionId] — edit a class that hasn't happened.
 * POST  — { action: "cancel", reason? }: cancel it; enrolled students are told.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { cancelSession, updateSession } from "@/lib/courses";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; sessionId: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    return NextResponse.json({ item: await updateSession(id, sessionId, auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    const b = await bodyOf(request);
    if (b.action !== "cancel") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    return NextResponse.json({ item: await cancelSession(id, sessionId, auth.id, b.reason) });
  } catch (err) {
    return eduError(err);
  }
}
