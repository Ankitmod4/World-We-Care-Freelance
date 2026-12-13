/**
 * POST /api/user/education/courses/[id]/materials/[materialId]/link → { url, expiresAt }
 * A five-minute link to open a file. The teacher and enrolled learners.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { materialFileLink } from "@/lib/course-materials";
import { eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; materialId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id, materialId } = await params;
  try {
    return NextResponse.json(await materialFileLink(id, materialId, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}
