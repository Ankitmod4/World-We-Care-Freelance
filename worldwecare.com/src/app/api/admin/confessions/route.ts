/**
 * GET /api/admin/confessions?status=PENDING|REPORTED|APPROVED|REJECTED|REMOVED|ALL&q=&category=<slug>&page=&perPage=
 * → { items, total, page, perPage, totalPages, counts }. Needs confessions.moderate.
 * Anonymous authors are not in the response — see /api/admin/confessions/reveal.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { isConfessionAdminStatus, listConfessionsAdmin } from "@/lib/confessions-admin";
import { categoryIdForSlug } from "@/lib/post-categories";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = new URL(request.url).searchParams;
  const status = sp.get("status");
  return NextResponse.json(
    await listConfessionsAdmin({
      status: isConfessionAdminStatus(status) ? status : "PENDING",
      q: sp.get("q"),
      categoryId: await categoryIdForSlug("confession", sp.get("category")),
      page: Number(sp.get("page")) || 1,
      perPage: Number(sp.get("perPage")) || 25,
    }),
  );
}
