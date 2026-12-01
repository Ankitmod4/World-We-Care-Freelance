/**
 * POST /api/user/auth/logout — clears the community session cookie.
 * Redirects to `/` when submitted from a plain <form> (no JS path).
 *
 * The mobile app may send `{ pushToken }` as JSON: that one device's
 * push token is removed for the signed-in member (the app also calls
 * `DELETE /api/user/push-tokens` first — this is the backstop). Other
 * devices keep their tokens.
 */

import { NextResponse } from "next/server";
import { clearUserCookie, getCurrentUser } from "@/lib/user-auth";
import { unregisterPushToken } from "@/lib/push";

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as { pushToken?: unknown };
    if (typeof body.pushToken === "string" && body.pushToken && body.pushToken.length <= 255) {
      const me = await getCurrentUser().catch(() => null);
      if (me) await unregisterPushToken(me.id, body.pushToken).catch(() => false);
    }
  }
  await clearUserCookie();
  // If the caller was a <form action> on the frontend nav, send them
  // back home. XHR callers can ignore the redirect.
  const referer = request.headers.get("referer");
  const url = new URL("/", referer ?? "http://localhost");
  return NextResponse.redirect(url, 303);
}
