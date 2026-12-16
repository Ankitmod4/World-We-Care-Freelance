/**
 * POST /api/user/education/consents/[enrollmentId] { action } → { consents, cleared? } — the parent.
 *   action "withdraw":       withdraw consent; the child leaves the course (the ordinary leave flow).
 *   action "stopRecordings": clear the child's recording consent on classes not yet ended,
 *                            so they're asked again before taking part.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { stopRecordingConsent, withdrawChildConsent } from "@/lib/education-consent";
import { EducationError } from "@/lib/teachers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ enrollmentId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { enrollmentId } = await params;
  try {
    const { action } = await bodyOf(request);
    if (action === "withdraw") return NextResponse.json({ consents: await withdrawChildConsent(auth.id, enrollmentId) });
    if (action === "stopRecordings") return NextResponse.json(await stopRecordingConsent(auth.id, enrollmentId));
    throw new EducationError("Unknown action.");
  } catch (err) {
    return eduError(err);
  }
}
