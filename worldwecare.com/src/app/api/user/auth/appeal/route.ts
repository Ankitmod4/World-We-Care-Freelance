/**
 * Appeals against a ban or suspension, for members who can't sign in.
 * The token comes from a sign-in with the right password (lib/account-appeal).
 *
 * GET  ?token=  → AccountAppealState (the reason, until when, the appeal and the team's replies)
 * POST { token, message } → { ok, ref }: file the appeal, or add to the open one.
 */
import { NextRequest, NextResponse } from "next/server";
import { accountAppealState, readAppealToken, submitAccountAppeal } from "@/lib/account-appeal";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const expired = () =>
  NextResponse.json({ error: "This page has expired. Sign in again to see your appeal.", code: "APPEAL_EXPIRED" }, { status: 401 });

export async function GET(request: NextRequest) {
  const userId = readAppealToken(request.nextUrl.searchParams.get("token"));
  if (!userId) return expired();
  const state = await accountAppealState(userId);
  if (!state) return expired();
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  if (ip && !rateLimit(`appeal:${ip}`, 10, 60 * 60_000).ok) {
    return NextResponse.json({ error: "Too many tries. Please wait a while." }, { status: 429 });
  }
  const b = (await request.json().catch(() => ({}))) as { token?: unknown; message?: unknown };
  const userId = readAppealToken(b.token);
  if (!userId) return expired();
  try {
    return NextResponse.json({ ok: true, ref: await submitAccountAppeal(userId, b.message) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't send it." }, { status: 400 });
  }
}
