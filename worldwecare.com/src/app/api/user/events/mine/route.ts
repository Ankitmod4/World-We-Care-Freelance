/**
 * GET /api/user/events/mine — the member's own submitted events (any status,
 * with the rejection reason) and the approved events they're going to.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listMyRsvps } from "@/lib/events";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const [hosted, going] = await Promise.all([
    prisma.event.findMany({
      where: { hostUserId: auth.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        slug: true,
        title: true,
        summary: true,
        coverUrl: true,
        startsAt: true,
        endsAt: true,
        timezone: true,
        isOnline: true,
        venueName: true,
        city: true,
        rsvpCount: true,
        capacity: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        category: { select: { id: true, name: true, slug: true, emoji: true, color: true } },
      },
    }),
    listMyRsvps(auth.id, 30),
  ]);
  return NextResponse.json({ hosted, going });
}
