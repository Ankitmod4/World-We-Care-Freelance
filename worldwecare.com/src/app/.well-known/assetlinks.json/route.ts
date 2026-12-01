/**
 * GET /.well-known/assetlinks.json — Android App Links verification.
 * Built from env ANDROID_CERT_SHA256 (comma-separated); 404 when unset.
 */
import { NextResponse } from "next/server";
import { androidAssetLinks } from "@/lib/app-links";

export const dynamic = "force-dynamic";

export function GET() {
  const body = androidAssetLinks();
  if (!body) return NextResponse.json({ error: "Not configured." }, { status: 404 });
  return NextResponse.json(body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" },
  });
}
