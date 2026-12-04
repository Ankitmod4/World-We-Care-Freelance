/**
 * GET /api/admin/users/[id]/activity?page=&perPage=&kind=user|admin
 *
 * Two feeds — user's own activity (login, signup, password changes)
 * or the admin-side action log for this user. Split by `kind` so
 * the client can render two clean tabs.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  getAdminActionsForUser,
  getUserActivityAdmin,
} from "@/lib/users-admin";
import { pageParam, sizeParam } from "@/lib/query-params";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const { searchParams } = new URL(request.url);
  const page = pageParam(searchParams) ?? 1;
  const perPage = sizeParam(searchParams, "perPage") ?? 25;
  const kind = searchParams.get("kind") === "admin" ? "admin" : "user";

  const result =
    kind === "admin"
      ? await getAdminActionsForUser(id, page, perPage)
      : await getUserActivityAdmin(id, page, perPage);

  return NextResponse.json(result);
}
