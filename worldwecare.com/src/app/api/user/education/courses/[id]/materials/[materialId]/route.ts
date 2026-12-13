/**
 * PATCH  /api/user/education/courses/[id]/materials/[materialId] { title?, note?, sessionId?, url? (links only) } → { item }
 * DELETE /api/user/education/courses/[id]/materials/[materialId] → { ok: true }
 * Teacher only.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { deleteMaterial, updateMaterial } from "@/lib/course-materials";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; materialId: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, materialId } = await params;
  try {
    return NextResponse.json({ item: await updateMaterial(id, materialId, auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, materialId } = await params;
  try {
    await deleteMaterial(id, materialId, auth.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return eduError(err);
  }
}
