/**
 * GET  /api/user/campaigns — published campaigns, scoped to the
 *      reader's country picker.
 * POST /api/user/campaigns — submit one. Lands PENDING.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listCampaigns, submitCampaign } from "@/lib/campaigns";
import { categoryIdForSlug } from "@/lib/campaign-categories";
import { pageParam, sizeParam } from "@/lib/query-params";
import { tooFast } from "@/lib/spam-guard";
import { withEdit } from "@/lib/submissions";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  return NextResponse.json({
    campaigns: await listCampaigns({
      countryId: sp.get("countryId"),
      viewerId: auth.id,
      // ?category=<slug>, so the category page's URL and the request it
      // makes say the same thing. An unknown slug means no filter
      // rather than an error — a stale link shows everything, not a
      // dead end. Same rule as petitions.
      categoryId: await categoryIdForSlug(sp.get("category")),
      liveOnly: sp.get("live") === "1",
      take: sizeParam(sp, "take"),
      page: pageParam(sp),
    }),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;

  const sent = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!sent) return NextResponse.json({ error: "Expected a JSON object." }, { status: 400 });

  // Note what is NOT read off the body: status, ctaUrl, startsAt,
  // endsAt, chatRoomId, petitionId. Those are admin curation, and a
  // POST that quietly honoured them would be the review step's back
  // door. `submitCampaign`'s docblock says why for each.
  let result: Awaited<ReturnType<typeof submitCampaign>>;
  try {
    const { body, edit } = await withEdit("campaign", sent, auth.id);
    result = await submitCampaign(
      {
        title: String(body.title ?? ""),
        summary: body.summary == null ? null : String(body.summary),
        body: String(body.body ?? ""),
        categoryId: body.categoryId == null ? null : String(body.categoryId),
        countryId: body.countryId == null ? null : String(body.countryId),
        coverUrl: body.coverUrl == null ? null : String(body.coverUrl),
        photos: Array.isArray(body.photos)
          ? (body.photos as Array<{ url?: unknown; alt?: unknown }>)
          : null,
        groupSlug: body.groupSlug == null ? null : String(body.groupSlug),
        // An edit fills unsent fields from the saved row, where they're Dates.
        startsAt: body.startsAt == null ? null : body.startsAt instanceof Date ? body.startsAt.toISOString() : String(body.startsAt),
        endsAt: body.endsAt == null ? null : body.endsAt instanceof Date ? body.endsAt.toISOString() : String(body.endsAt),
        meetingPlace: body.meetingPlace == null ? null : String(body.meetingPlace),
        respondersNeeded: body.respondersNeeded == null || body.respondersNeeded === "" ? null : Number(body.respondersNeeded),
      },
      { id: auth.id, displayName: auth.displayName, avatarUrl: auth.avatarUrl },
      edit,
    );
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't submit that campaign.") }, { status: 400 });
  }

  if (!result.ok) {
    const messages = {
      TITLE: "Give the campaign a clear title — at least a few words.",
      BODY: "Explain what the campaign is for and what you want to happen. A couple of sentences at least.",
      CATEGORY: "Choose what this campaign is about.",
      GROUP: "Only members of the group can start a mission in it.",
      WHEN: "Set when the mission happens: a start in the future, and an end after it, at most a week later.",
      PLACE: "Say where to meet: an address, a landmark, or Online.",
      RESPONDERS: "Ask for between 1 and 200 responders, or leave it empty.",
    };
    return NextResponse.json({ error: messages[result.error] }, { status: 400 });
  }

  return NextResponse.json({ slug: result.slug }, { status: 201 });
}
