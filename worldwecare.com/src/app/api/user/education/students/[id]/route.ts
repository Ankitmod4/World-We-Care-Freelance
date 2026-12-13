/**
 * PATCH  /api/user/education/students/[id] — { name?, birthYear? }.
 * DELETE /api/user/education/students/[id] — removes the profile and its enrolments.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { removeChild, updateChild } from "@/lib/families";
import { bodyOf, eduError } from "@/lib/education-route";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ children: await updateChild(auth.id, id, await bodyOf(request)) });
  } catch (err) {
    return eduError(err);
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json({ children: await removeChild(auth.id, id) });
  } catch (err) {
    return eduError(err);
  }
}
