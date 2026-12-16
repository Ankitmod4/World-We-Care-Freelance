/**
 * GET /api/user/education/learning/plan → { plan } — the member's own learning plan (adults).
 * PUT /api/user/education/learning/plan { goals?, subjects?, hoursPerWeek?, notes?, shared? } → { plan }.
 *     The text fields are replaced as sent; `shared` alone flips "Let my teachers see it".
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { getMyPlan, saveMyPlan } from "@/lib/learning-plans";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ plan: await getMyPlan(auth.id) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  try {
    return NextResponse.json({ plan: await saveMyPlan(auth.id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}
