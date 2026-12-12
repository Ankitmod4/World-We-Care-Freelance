/**
 * POST /api/user/verifications/[kind]/submit  { declaration: true }
 * Send the application to the team. Everything required must be there.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { publicError } from "@/lib/public-error";
import { kindFromSlug } from "@/lib/verification-kinds";
import { submitMyVerification } from "@/lib/verifications";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const kind = kindFromSlug((await params).kind);
  if (!kind) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return NextResponse.json({ item: await submitMyVerification(auth.id, kind, body.declaration) });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't send your application.") }, { status: 400 });
  }
}
