/**
 * POST /api/user/verifications/documents/[id]/link → { url, expiresAt }
 * A link to view one of your own documents, valid for five minutes.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { myDocumentLink } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const link = await myDocumentLink(auth.id, (await params).id);
  if (!link) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(link, { headers: { "Cache-Control": "no-store" } });
}
