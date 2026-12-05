/**
 * "Download my data" (src/lib/data-export.ts).
 *
 * GET  — the file itself, for the signed-in member. Or, with ?token=, for
 *        whoever holds a link from POST: that is how the app downloads it,
 *        since the phone's browser has no session of its own.
 * POST — a download link valid for ten minutes, for the app.
 *
 * The link is signed for one member and dies with a password change
 * (sessionsValidFrom), same as their sessions. Downloads are limited per
 * member: building the file reads every table they appear in.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/user-auth";
import { buildDataExport } from "@/lib/data-export";
import { issueToken, verifyTokenDetailed, type SessionCookie } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { appBaseUrl } from "@/lib/app-url";

export const dynamic = "force-dynamic";

const LINK_MINUTES = 10;
const PER_HOUR = 5;

/** Its own key (domain-separated from the session key), so a session cookie is never a valid link. */
const EXPORT_LINK: SessionCookie = {
  name: "wwc-data-export",
  secret: `${process.env.USER_SESSION_SECRET ?? "dev-user-fallback-do-not-use-in-production"}:data-export-v1`,
};

async function memberFromLink(token: string): Promise<string | null> {
  const v = await verifyTokenDetailed(EXPORT_LINK, token);
  if (!v || Date.now() - v.issuedAt > LINK_MINUTES * 60_000) return null;
  const user = await prisma.user.findUnique({ where: { id: v.subjectId }, select: { sessionsValidFrom: true } });
  if (!user || (user.sessionsValidFrom && v.issuedAt < user.sessionsValidFrom.getTime())) return null;
  return v.subjectId;
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  let userId: string;
  if (token) {
    const id = await memberFromLink(token);
    if (!id) {
      return new NextResponse("This download link has expired. Ask for a new one in the app: Settings, then Download your data.", {
        status: 410,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    userId = id;
  } else {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;
    userId = auth.id;
  }

  const limit = rateLimit(`data-export:${userId}`, PER_HOUR, 60 * 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "You've downloaded your data a few times already. Try again in an hour." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const data = await buildDataExport(userId);
  if (!data) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="worldwecare-my-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const token = await issueToken(EXPORT_LINK, auth.id);
  return NextResponse.json({
    url: `${appBaseUrl(request).replace(/\/$/, "")}/api/user/settings/export?token=${encodeURIComponent(token)}`,
    expiresInMinutes: LINK_MINUTES,
  });
}
