/**
 * GET /api/user/town-heroes/[slug] — one hero with the full story (`body`)
 * (was web-only). APPROVED for everyone; PENDING/REJECTED only for the
 * nominator. (The folder is [id] because the sibling heart route takes the id.)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getTownHero } from "@/lib/town-heroes";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id: slug } = await params;
  const hero = await getTownHero(slug, auth.id);
  if (!hero) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ hero });
}
