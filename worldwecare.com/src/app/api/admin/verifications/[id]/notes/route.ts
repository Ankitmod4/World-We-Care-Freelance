/**
 * POST /api/admin/verifications/[id]/notes  { note }
 * An internal note on the application. Never shown to the applicant.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { publicError } from "@/lib/public-error";
import { addVerificationNote } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return NextResponse.json(await addVerificationNote(auth, (await params).id, body.note));
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't save the note.") }, { status: 400 });
  }
}
