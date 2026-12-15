/** GET — the group review queue (community.groups). */
import { NextRequest, NextResponse } from "next/server";
import type { GroupStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/admin-auth";
import { listAdminGroups } from "@/lib/groups-admin";

export const dynamic = "force-dynamic";
const STATUSES = new Set(["PENDING", "APPROVED", "REJECTED", "REMOVED", "ALL"]);

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = new URL(request.url).searchParams;
  const raw = sp.get("status") ?? "PENDING";
  const status = (STATUSES.has(raw) ? raw : "PENDING") as GroupStatus | "ALL";
  return NextResponse.json(await listAdminGroups({ status, q: sp.get("q") ?? undefined }));
}
