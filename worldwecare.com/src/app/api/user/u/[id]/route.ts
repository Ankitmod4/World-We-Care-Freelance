/**
 * GET a public read-only profile, plus everything the web `/u/[id]`
 * page loads server-side: the viewer's follow and block state and the
 * member's public streaks and badges.
 *
 * Block state is one-directional on purpose: `blockedByMe` says whether
 * the VIEWER blocked this member. Whether the member blocked the viewer
 * is never returned — telling someone they were blocked is exactly the
 * signal blocking is meant not to send.
 *
 * Streaks go through `listPublicStreaks` (per-streak `isPublic`, not
 * archived); badges through `listPublicBadges` (always public). The
 * gates live in those libs so this route cannot forget half of them.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getPublicProfile } from "@/lib/profile";
import { isFollowing } from "@/lib/follows";
import { prisma } from "@/lib/db";
import { listPublicStreaks } from "@/lib/streaks";
import { listPublicBadges } from "@/lib/badges";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const isSelf = id === auth.id;

  const [profile, following, followsYou, blockRow, streaks, badges] = await Promise.all([
    getPublicProfile(id, auth.id),
    isSelf ? Promise.resolve(false) : isFollowing(auth.id, id),
    isSelf ? Promise.resolve(false) : isFollowing(id, auth.id),
    isSelf
      ? Promise.resolve(null)
      : prisma.userBlock.findFirst({
          where: { blockerId: auth.id, blockedId: id },
          select: { blockedId: true },
        }),
    listPublicStreaks(id),
    listPublicBadges(id),
  ]);
  if (!profile) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({
    profile,
    isSelf,
    isFollowing: following,
    followsYou,
    blockedByMe: blockRow !== null,
    streaks,
    badges,
  });
}
