/**
 * GET /api/admin/town-heroes — the review queue.
 *
 * Paged with `page` (1-based, default 1) and `perPage` (1–100,
 * default 50). Response keeps `heroes` + `pendingCount` and adds
 * `total`, `page`, `perPage`, `pageCount`.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { countTownHeroesAdmin, listTownHeroesAdmin } from "@/lib/town-heroes";
import { prisma } from "@/lib/db";
import { pageParam, sizeParam } from "@/lib/query-params";

const STATUSES = ["PENDING", "APPROVED", "REJECTED", "ALL"] as const;
type QueueStatus = (typeof STATUSES)[number];

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { searchParams } = new URL(request.url);
  const raw = searchParams.get("status");
  // Unknown values fall back to the default instead of reaching Prisma.
  const status: QueueStatus = raw && (STATUSES as readonly string[]).includes(raw) ? (raw as QueueStatus) : "PENDING";
  const q = searchParams.get("q");
  const page = Math.max(1, Math.floor(pageParam(searchParams) ?? 1));
  const perPage = Math.min(100, Math.max(1, Math.floor(sizeParam(searchParams, "perPage") ?? 50)));
  const [heroes, total, pendingCount] = await Promise.all([
    listTownHeroesAdmin({ status, q, take: perPage, skip: (page - 1) * perPage }),
    countTownHeroesAdmin({ status, q }),
    prisma.townHero.count({ where: { status: "PENDING" } }),
  ]);
  return NextResponse.json({
    heroes,
    pendingCount,
    total,
    page,
    perPage,
    pageCount: Math.max(1, Math.ceil(total / perPage)),
  });
}
