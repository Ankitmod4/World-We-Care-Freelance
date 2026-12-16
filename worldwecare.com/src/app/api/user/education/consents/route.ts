/**
 * GET /api/user/education/consents → { consents } — a parent's consents, one row per child place:
 * when they agreed to the child joining, and which classes they agreed to be recorded.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { familyConsents } from "@/lib/education-consent";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ consents: await familyConsents(auth.id) }, { headers: { "Cache-Control": "no-store" } });
}
