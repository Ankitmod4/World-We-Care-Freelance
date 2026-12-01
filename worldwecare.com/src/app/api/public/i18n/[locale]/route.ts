/**
 * GET /api/public/i18n/[locale] — the UI string catalogue for one enabled
 * locale, for clients that can't read the `wwc-locale` cookie render
 * (the mobile app). Unknown or disabled codes fall back to English,
 * exactly like the website. Missing keys are absent (callers fall back
 * to their own English), English itself is always `{}`.
 *
 * `?scope=app` returns only what the mobile app looks up — its own
 * `mobile.*` keys plus `error.*` (server messages, see `errorKey`) —
 * so the app doesn't download and store the website's catalogue.
 *
 * 200 { locale, direction, messages: Record<key, string> }
 */
import { NextResponse } from "next/server";
import { getMessages, resolveLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = await resolveLocale(raw);
  const all = await getMessages(locale.code);
  const appOnly = new URL(request.url).searchParams.get("scope") === "app";
  const messages = appOnly
    ? Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith("mobile.") || k.startsWith("error.")))
    : all;
  return NextResponse.json(
    { locale: locale.code, direction: locale.direction, messages },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
