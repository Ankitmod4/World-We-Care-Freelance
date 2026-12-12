/**
 * GET  /api/user/confessions?cursor=&category=<slug>&q=&sort=new|top|discussed&mine=1
 *      → { items, nextCursor, wall: { canPost, requireApproval } }
 * POST /api/user/confessions — { body, isAnonymous?, categoryId?, imageUrl?, videoAssetId? }
 *      → 201 { item }. item.status is APPROVED (on the wall now) or
 *      PENDING (held for a moderator; item.heldReason says why).
 * Rules: src/lib/confessions.ts.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import {
  confessionsBlocked,
  createConfession,
  isConfessionSort,
  listConfessions,
  REQUIRE_APPROVAL_KEY,
} from "@/lib/confessions";
import { getHiddenIds } from "@/lib/blocks";
import { categoryIdForSlug, validCategoryId } from "@/lib/post-categories";
import { getSetting } from "@/lib/settings";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const sp = new URL(request.url).searchParams;
  const sort = sp.get("sort");
  const [page, blocked, requireApproval] = await Promise.all([
    (async () =>
      listConfessions({
        viewerId: auth.id,
        cursor: sp.get("cursor"),
        blockedIds: await getHiddenIds(auth.id),
        // An unknown slug means no filter: a stale link shows everything.
        categoryId: await categoryIdForSlug("confession", sp.get("category")),
        q: sp.get("q"),
        sort: isConfessionSort(sort) ? sort : "new",
        mine: sp.get("mine") === "1",
      }))(),
    confessionsBlocked(auth.id),
    getSetting<boolean>(REQUIRE_APPROVAL_KEY, false),
  ]);
  return NextResponse.json({ ...page, wall: { canPost: !blocked, requireApproval: requireApproval === true } });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "post");
  if (slow) return slow;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const item = await createConfession(auth.id, {
      body: typeof b.body === "string" ? b.body : "",
      imageUrl: typeof b.imageUrl === "string" ? b.imageUrl : null,
      // An id, never a URL — see resolveAttachedVideo.
      videoAssetId: typeof b.videoAssetId === "string" ? b.videoAssetId : null,
      // Anonymous unless they explicitly said otherwise.
      isAnonymous: b.isAnonymous !== false,
      authorName: auth.displayName,
      authorAvatar: auth.avatarUrl,
      categoryId: await validCategoryId("confession", b.categoryId),
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: publicError(err) }, { status: 400 });
  }
}
