/** GET /api/admin/education/teacher-profiles/count → { openCount }: teacher profile changes waiting for a look (sidebar badge). */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { teacherProfileChangeCount } from "@/lib/teacher-profile-review";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ openCount: await teacherProfileChangeCount() }, { headers: { "Cache-Control": "no-store" } });
}
