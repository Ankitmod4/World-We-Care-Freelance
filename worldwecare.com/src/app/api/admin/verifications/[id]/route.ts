/**
 * GET /api/admin/verifications/[id] — one application: answers, documents
 * (names only; open them through …/documents/[id]/link), full history
 * including internal notes, and the decisions possible from here.
 * 404 when the admin's roles don't cover its kind.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getVerificationAdmin } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const data = await getVerificationAdmin(auth, (await params).id);
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(data);
}
