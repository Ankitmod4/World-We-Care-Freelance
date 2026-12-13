/** GET /api/user/education/teachers?q=&cursor= — verified teachers. Public. */
import { NextRequest, NextResponse } from "next/server";
import { listTeachers } from "@/lib/teachers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(await listTeachers({ q: sp.get("q"), cursor: sp.get("cursor") }));
}
