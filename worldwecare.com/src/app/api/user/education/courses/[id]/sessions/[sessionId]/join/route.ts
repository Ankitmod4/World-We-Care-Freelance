/**
 * POST /api/user/education/courses/[id]/sessions/[sessionId]/join — { learner?: "self" | <child id>, recordingConsent?: true }
 *      → { url, kind: "live" | "meeting" }. Enrolled learners (and the teacher), from 15 minutes before
 *      the class to 15 minutes after. Records attendance once. A recorded class needs
 *      recordingConsent: true, otherwise 409 { code: "RECORDING_CONSENT" }.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { joinSession } from "@/lib/courses";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json(await joinSession(id, sessionId, auth.id, b.learner, b.recordingConsent));
  } catch (err) {
    return eduError(err);
  }
}
