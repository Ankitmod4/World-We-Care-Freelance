/** GET /api/user/submissions — everything the member sent in, newest first. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listMySubmissions } from "@/lib/submissions";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ submissions: await listMySubmissions(auth.id) });
}
