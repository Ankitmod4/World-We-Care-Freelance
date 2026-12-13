/**
 * GET  /api/user/education/students — my children's profiles.
 * POST /api/user/education/students — { name, birthYear } (ages 3–17, up to 10 children).
 * Accounts are 18+, so children learn through a parent (docs/features/education.md).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { addChild, listChildren } from "@/lib/families";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ children: await listChildren(auth.id) });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  try {
    return NextResponse.json({ children: await addChild(auth.id, await bodyOf(request)) }, { status: 201 });
  } catch (err) {
    return eduError(err);
  }
}
