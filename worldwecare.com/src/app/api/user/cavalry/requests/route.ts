/**
 * GET  /api/user/cavalry/requests?section=RESCUE|FIRST_RESPONDERS&status=active|done|completed|closed|all
 *        &kind=&countryId=&urgency=&q=&sort=new|urgent&mine=1&volunteering=1&cursor=
 *        &lat=&lng=&km= ("near me": nearest first, within km (default 100); the position is not saved)
 *      → { items, nextCursor }. Public; signed-in members don't see people they blocked.
 * POST /api/user/cavalry/requests — { section, kind, title, body, urgency?, countryId?, city?,
 *      lat?, lng?, photoUrl?, photoConsent?, volunteersNeeded?, liveStreamSlug? } → 201 { item }.
 *      item.status is OPEN, or PENDING when held for a moderator.
 * Rules: src/lib/aid-requests.ts.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { AID_NEAR_DEFAULT_KM, createAidRequest, isSection, listAidRequests, type AidListStatus } from "@/lib/aid-requests";
import { AID_URGENCIES } from "@/lib/aid-kinds";
import { getHiddenIds } from "@/lib/blocks";
import { aidError, bodyOf } from "@/lib/aid-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const viewer = await getCurrentUser();
  const sp = request.nextUrl.searchParams;
  const section = sp.get("section");
  const status = sp.get("status");
  const urgency = sp.get("urgency");
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  const km = Number(sp.get("km") || AID_NEAR_DEFAULT_KM);
  const near = sp.has("lat") && sp.has("lng") && Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat, lng, km: Number.isFinite(km) ? Math.min(2000, Math.max(1, km)) : AID_NEAR_DEFAULT_KM }
    : null;
  return NextResponse.json(
    await listAidRequests({
      viewerId: viewer?.id ?? null,
      section: isSection(section) ? section : null,
      status: status === "done" || status === "completed" || status === "closed" || status === "all" ? (status as AidListStatus) : "active",
      kind: sp.get("kind"),
      countryId: sp.get("countryId"),
      urgency: urgency && (AID_URGENCIES as readonly string[]).includes(urgency) ? (urgency as (typeof AID_URGENCIES)[number]) : null,
      q: sp.get("q"),
      mine: sp.get("mine") === "1",
      volunteering: sp.get("volunteering") === "1",
      needsVolunteers: sp.get("needsVolunteers") === "1",
      sort: sp.get("sort") === "urgent" ? "urgent" : "new",
      near,
      cursor: sp.get("cursor"),
      blockedIds: viewer ? await getHiddenIds(viewer.id) : [],
    }),
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  try {
    const item = await createAidRequest(auth, await bodyOf(request));
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return aidError(err);
  }
}
