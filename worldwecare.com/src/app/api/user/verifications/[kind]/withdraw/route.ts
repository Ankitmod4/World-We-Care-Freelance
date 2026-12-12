/**
 * POST /api/user/verifications/[kind]/withdraw
 * Take back an application that is waiting for review. It becomes a draft.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { publicError } from "@/lib/public-error";
import { kindFromSlug } from "@/lib/verification-kinds";
import { withdrawMyVerification } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const kind = kindFromSlug((await params).kind);
  if (!kind) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json({ item: await withdrawMyVerification(auth.id, kind) });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't withdraw it.") }, { status: 400 });
  }
}
