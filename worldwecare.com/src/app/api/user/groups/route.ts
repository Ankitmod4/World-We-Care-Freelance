/**
 * GET  /api/user/groups — approved groups, biggest first.
 *      ?category=<slug>  ?q=<text>  ?page=  ?take=
 * POST /api/user/groups — create one. Lands PENDING (an admin approves it).
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { createGroup, groupCategoryIdForSlug, listGroups } from "@/lib/groups";
import { pageParam, sizeParam } from "@/lib/query-params";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const viewer = await getCurrentUser();
  const sp = new URL(request.url).searchParams;
  const groups = await listGroups({
    viewerId: viewer?.id ?? null,
    categoryId: await groupCategoryIdForSlug(sp.get("category")),
    q: sp.get("q"),
    take: sizeParam(sp, "take"),
    page: pageParam(sp),
  });
  return NextResponse.json({ groups }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const slow = tooFast(viewer.id, "submission");
  if (slow) return slow;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Expected a JSON object." }, { status: 400 });
  const str = (v: unknown) => (v == null ? null : String(v));

  const result = await createGroup(
    {
      name: String(body.name ?? ""),
      tagline: str(body.tagline),
      about: String(body.about ?? ""),
      categoryId: str(body.categoryId),
      countryId: str(body.countryId),
      coverUrl: str(body.coverUrl),
    },
    { id: viewer.id, displayName: viewer.displayName, avatarUrl: viewer.avatarUrl },
  );
  if (!result.ok) {
    const messages = {
      NAME: "Give the group a name — at least 3 characters.",
      ABOUT: "Say what the group is for and what members will do. A couple of sentences at least.",
      CATEGORY: "Choose what this group is about.",
      TOO_MANY: "You already have groups waiting for review. Once they're checked you can create another.",
    };
    return NextResponse.json({ error: messages[result.error] }, { status: 400 });
  }
  return NextResponse.json({ slug: result.slug }, { status: 201 });
}
