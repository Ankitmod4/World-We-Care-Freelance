/**
 * GET   /api/user/cavalry/requests/[id] → { item } (public; held ones only for their author)
 * PATCH /api/user/cavalry/requests/[id] — author only; same fields as POST except section.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { getAidRequest, updateAidRequest } from "@/lib/aid-requests";
import { aidError, bodyOf } from "@/lib/aid-route";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  const item = await getAidRequest(id, viewer?.id ?? null);
  if (!item) return NextResponse.json({ error: "That request isn't there any more." }, { status: 404 });
  return NextResponse.json({ item });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    delete b.section;
    return NextResponse.json({ item: await updateAidRequest(id, auth.id, b) });
  } catch (err) {
    return aidError(err);
  }
}
