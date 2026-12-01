/**
 * GET /.well-known/apple-app-site-association — iOS universal links.
 * Built from env APPLE_TEAM_ID; 404 when unset. Served as JSON with no
 * redirect (Apple's CDN does not follow redirects).
 */
import { NextResponse } from "next/server";
import { appleAppSiteAssociation } from "@/lib/app-links";

export const dynamic = "force-dynamic";

export function GET() {
  const body = appleAppSiteAssociation();
  if (!body) return NextResponse.json({ error: "Not configured." }, { status: 404 });
  return NextResponse.json(body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" },
  });
}
