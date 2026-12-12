/**
 * GET /api/user/verifications/[kind] — the member's application (an empty
 *     one when they haven't started), with documents and history.
 * PUT /api/user/verifications/[kind] — save answers. Half-finished is fine;
 *     `missing` says what still stops it being sent.
 *
 * [kind] is responder | teacher | organization.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { publicError } from "@/lib/public-error";
import { kindFromSlug } from "@/lib/verification-kinds";
import { getMyVerification, saveMyVerification, verificationLimits } from "@/lib/verifications";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ kind: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const kind = kindFromSlug((await params).kind);
  if (!kind) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ item: await getMyVerification(auth.id, kind), limits: verificationLimits() });
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const kind = kindFromSlug((await params).kind);
  if (!kind) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const item = await saveMyVerification(auth.id, kind, {
      legalName: body.legalName,
      dateOfBirth: body.dateOfBirth,
      countryId: body.countryId,
      about: body.about,
      details: body.details,
    });
    return NextResponse.json({ item });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't save your answers.") }, { status: 400 });
  }
}
