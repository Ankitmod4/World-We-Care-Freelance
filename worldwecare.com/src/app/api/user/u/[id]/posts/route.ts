/** GET a member's public (non-anonymous) posts. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { isBlockedBy } from "@/lib/blocks";
import { canSeeProfile } from "@/lib/privacy";
import { listFeed } from "@/lib/posts-feed";
import { sizeParam } from "@/lib/query-params";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  // Blocked, or a private profile the viewer may not see (lib/privacy): nothing.
  if ((await isBlockedBy(id, auth.id)) || !(await canSeeProfile(auth.id, id))) return NextResponse.json({ items: [], nextCursor: null });
  const sp = new URL(request.url).searchParams;
  const page = await listFeed({
    viewerId: auth.id,
    authorId: id,
    excludeAnonymous: true,
    cursor: sp.get("cursor"),
    limit: sizeParam(sp, "limit"),
  });
  return NextResponse.json(page);
}
