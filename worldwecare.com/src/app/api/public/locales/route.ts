/**
 * GET /api/public/locales — the languages that are switched on, for the
 * app's "Translate to" picker. English (the source) is always first.
 */
import { NextResponse } from "next/server";
import { listEnabledLocales } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function GET() {
  const locales = await listEnabledLocales();
  return NextResponse.json({ locales: locales.map((l) => ({ code: l.code, name: l.name, nativeName: l.nativeName, direction: l.direction })) });
}
