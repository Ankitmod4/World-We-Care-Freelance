/**
 * POST /api/user/auth/verify-email  { token }
 *
 * The app's version of the /verify page: the emailed confirm link opens
 * the app (deep link) and the app posts the token here. Same rules as
 * the page — single-use, 24 h, idempotent — via `confirmEmailToken`.
 *
 * No session is needed (the link may be opened on another device). When
 * the caller IS signed in as that member, the verified-claim cookie is
 * minted too, so the app can leave the verify gate straight away.
 *
 * 200 { ok: true, signedInAsThisUser } | 400 { error }
 */
import { NextResponse } from "next/server";
import { getSessionUser, setVerifiedCookie } from "@/lib/user-auth";
import { confirmEmailToken } from "@/lib/verification";
import { appBaseUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const result = await confirmEmailToken(token, appBaseUrl(request));
  if (!result.ok || !result.userId) {
    return NextResponse.json({ error: result.error ?? "Invalid or expired link." }, { status: 400 });
  }
  const session = await getSessionUser();
  const mine = session?.id === result.userId;
  if (mine) await setVerifiedCookie(result.userId);
  return NextResponse.json({ ok: true, signedInAsThisUser: mine });
}
