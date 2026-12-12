/**
 * DELETE /api/user/verifications/documents/[id]
 * Remove one of your documents while the application can still be edited.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { publicError } from "@/lib/public-error";
import { deleteMyDocument } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ item: await deleteMyDocument(auth.id, (await params).id) });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't remove the document.") }, { status: 400 });
  }
}
