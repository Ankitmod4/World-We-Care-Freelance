/**
 * GET /api/user/groups/postable?petition=<slug>
 * The member's approved groups, each saying whether this petition is
 * already there and when they may next post one (the weekly limit).
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { groupsToPostInto } from "@/lib/groups";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const slug = new URL(request.url).searchParams.get("petition");
  const petition = slug ? await prisma.petition.findUnique({ where: { slug }, select: { id: true } }) : null;
  const groups = await groupsToPostInto(viewer.id, petition?.id ?? null);
  return NextResponse.json({ groups }, { headers: { "Cache-Control": "no-store" } });
}
