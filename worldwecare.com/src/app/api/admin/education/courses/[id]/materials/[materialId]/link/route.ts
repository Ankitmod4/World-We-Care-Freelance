/** POST /api/admin/education/courses/[id]/materials/[materialId]/link → { url, expiresAt }: open a file, for five minutes. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { adminMaterialLink } from "@/lib/course-materials";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; materialId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id, materialId } = await params;
  try {
    return NextResponse.json(await adminMaterialLink(auth, id, materialId), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
