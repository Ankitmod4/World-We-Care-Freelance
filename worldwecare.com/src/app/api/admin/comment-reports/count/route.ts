/** GET — how many are open, for the sidebar badge. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { openCommentReportCount } from "@/lib/comment-reports";
import { allows } from "@/lib/admin-permissions";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ openCount: await openCommentReportCount(!allows(auth, "community.posts")) }, { headers: { "Cache-Control": "no-store" } });
}
