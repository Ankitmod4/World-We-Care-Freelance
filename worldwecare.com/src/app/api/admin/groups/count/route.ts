/** GET — how many groups are waiting for review, for the sidebar badge. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const openCount = await prisma.group.count({ where: { status: "PENDING" } });
  return NextResponse.json({ openCount }, { headers: { "Cache-Control": "no-store" } });
}
