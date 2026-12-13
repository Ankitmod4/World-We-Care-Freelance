/**
 * DELETE /api/admin/education/courses/[id]/materials/[materialId] { reason } → { ok: true }
 * The Education team takes down material that breaks the rules. The teacher is told why.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { removeMaterialAdmin } from "@/lib/course-materials";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string; materialId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id, materialId } = await params;
  try {
    await removeMaterialAdmin(auth, id, materialId, (await bodyOf(request)).reason);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return eduError(err);
  }
}
