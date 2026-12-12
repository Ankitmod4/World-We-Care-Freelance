/**
 * POST /api/admin/verifications/[id]/decision
 *   { decision: "APPROVE"|"REJECT"|"REQUEST_INFO"|"SUSPEND"|"REINSTATE", message? }
 *
 * REJECT, REQUEST_INFO and SUSPEND need a message: the applicant reads
 * it. The applicant is told in the app and by email; the audit log
 * records it.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { publicError } from "@/lib/public-error";
import { decideVerification } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return NextResponse.json(await decideVerification(auth, (await params).id, body.decision, body.message));
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't save the decision.") }, { status: 400 });
  }
}
