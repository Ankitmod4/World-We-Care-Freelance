/** DELETE /api/user/cavalry/requests/[id]/updates/[updateId] — delete my own update. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteAidUpdate } from "@/lib/aid-requests";
import { aidError } from "@/lib/aid-route";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string; updateId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, updateId } = await params;
  try {
    return NextResponse.json({ item: await deleteAidUpdate(id, updateId, auth.id) });
  } catch (err) {
    return aidError(err);
  }
}
