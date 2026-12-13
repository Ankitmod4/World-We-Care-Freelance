/**
 * GET /api/user/settings/notifications → { prefs: { push, email }, groups, emailGroups }.
 * PUT  — { push?: { <group>: boolean }, email?: { <group>: boolean } } (merged; unknown keys ignored).
 * The in-app list keeps everything; these only decide push and email. Crisis alerts and
 * account/security notices can't be muted. See src/lib/notification-prefs.ts.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { EMAIL_GROUPS, NOTIF_GROUPS, getNotificationPrefs, saveNotificationPrefs } from "@/lib/notification-prefs";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ prefs: await getNotificationPrefs(auth.id), groups: NOTIF_GROUPS, emailGroups: EMAIL_GROUPS });
}

export async function PUT(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => ({}));
  return NextResponse.json({ prefs: await saveNotificationPrefs(auth.id, body), groups: NOTIF_GROUPS, emailGroups: EMAIL_GROUPS });
}
