/** GET /api/user/education/learning/history → { currency, enrollments (every place, any status, with progress), payments (course fees and donations) }. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { learningHistory } from "@/lib/learning-progress";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await learningHistory(auth.id), { headers: { "Cache-Control": "no-store" } });
}
