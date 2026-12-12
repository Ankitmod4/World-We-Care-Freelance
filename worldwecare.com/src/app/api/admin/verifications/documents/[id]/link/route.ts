/**
 * POST /api/admin/verifications/documents/[id]/link → { url, expiresAt }
 *
 * A five-minute link to view one applicant document. Only for kinds the
 * admin's roles cover; every link minted is written to the audit log
 * (VERIFICATION_DOCUMENT_VIEWED). POST, not GET, so nothing prefetches it.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { adminDocumentLink } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const link = await adminDocumentLink(auth, (await params).id);
  if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(link, { headers: { "Cache-Control": "no-store" } });
}
