/**
 * GET /api/user/settings/security — Settings → Security: the member's
 * recent sign-ins and failed attempts (newest first, up to 20), each with
 * the device from its user agent and a partly masked address.
 *
 * → { signIns: SignInEntry[] } (src/lib/sign-in-history.ts)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listSignIns } from "@/lib/sign-in-history";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const signIns = await listSignIns(auth.id, 20);
  return NextResponse.json({ signIns }, { headers: { "Cache-Control": "no-store" } });
}
