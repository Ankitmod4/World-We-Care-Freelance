/** GET /api/user/education/learning — courses I'm enrolled in and my upcoming classes. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { myLearning } from "@/lib/courses";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await myLearning(auth.id));
}
