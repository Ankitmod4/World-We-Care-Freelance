/** POST /api/user/cavalry/requests/[id]/status — { status: OPEN|IN_PROGRESS|RESOLVED|CLOSED, note? }. Author only. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { setAidStatus } from "@/lib/aid-requests";
import { aidError, bodyOf } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    const b = await bodyOf(request);
    return NextResponse.json({ item: await setAidStatus(id, auth.id, b.status, b.note) });
  } catch (err) {
    return aidError(err);
  }
}
