/**
 * GET /api/admin/support/tickets?filter=ACTIVE|OPEN|WAITING_MEMBER|RESOLVED|CLOSED|ALL&kind=&assigned=me|none&q=&page=&perPage=
 * support.manage sees every ticket; finance.donations sees payment disputes only.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { listTicketsAdmin } from "@/lib/support";
import { supportError } from "@/lib/support-route";
import { pageParam, sizeParam } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  try {
    return NextResponse.json(
      await listTicketsAdmin(auth, {
        filter: sp.get("filter")?.toUpperCase(),
        kind: sp.get("kind")?.toUpperCase(),
        assigned: sp.get("assigned"),
        q: sp.get("q"),
        page: pageParam(sp) ?? 1,
        perPage: sizeParam(sp, "perPage") ?? 25,
      }),
    );
  } catch (err) {
    return supportError(err);
  }
}
