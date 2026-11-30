/**
 * POST /api/user/auth/confirm-email-change  { token }
 *
 * The app's version of the /verify-email-change page. Swaps in the
 * pending address (re-checking it is still free) via `confirmEmailChange`.
 * Lives under /auth so it works signed out and outside the verify gate,
 * exactly like the emailed link.
 *
 * 200 { ok: true, email } | 400 { error }
 */
import { NextResponse } from "next/server";
import { confirmEmailChange } from "@/lib/account";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!token) return NextResponse.json({ error: "Invalid or expired link." }, { status: 400 });
  const result = await confirmEmailChange(token);
  if (!result.ok || !result.email) {
    return NextResponse.json({ error: result.error ?? "Invalid or expired link." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, email: result.email });
}
