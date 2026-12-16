/**
 * POST /api/user/auth/confirm-email-change  { token }
 *
 * The app's version of the /verify-email-change page. Swaps in the
 * pending address (re-checking it is still free) via `confirmEmailChange`.
 * Lives under /auth so it works signed out and outside the verify gate,
 * exactly like the emailed link.
 *
 * Confirming signs the account out everywhere (see confirmEmailChange).
 * If the device sending this is signed in to the same account, it gets
 * a fresh session so the person isn't logged out by their own action.
 *
 * 200 { ok: true, email, stillSignedIn } | 400 { error }
 */
import { NextResponse } from "next/server";
import { confirmEmailChange } from "@/lib/account";
import { getSessionUser, setUserCookie } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!token) return NextResponse.json({ error: "Invalid or expired link." }, { status: 400 });
  const me = await getSessionUser().catch(() => null);
  const result = await confirmEmailChange(token);
  if (!result.ok || !result.email) {
    return NextResponse.json({ error: result.error ?? "Invalid or expired link." }, { status: 400 });
  }
  const stillSignedIn = !!me && me.id === result.userId;
  if (stillSignedIn) await setUserCookie(me.id);
  return NextResponse.json({ ok: true, email: result.email, stillSignedIn });
}
