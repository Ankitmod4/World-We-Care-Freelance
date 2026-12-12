/**
 * GET  /api/admin/settings/general — read every general.* key
 * PUT  /api/admin/settings/general — upsert a partial update
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireAdminRole } from "@/lib/admin-auth";
import { logAdminAction } from "@/lib/admin-action-log";
import { getGroup, setSettings } from "@/lib/settings";
import type { Prisma } from "@prisma/client";

const ALLOWED_KEYS = [
  "general.siteName",
  "general.tagline",
  "general.description",
  "general.textLogo",
  "general.svgLogo",
  "general.logoUrl",
  "general.faviconUrl",
  "general.supportEmail",
] as const;

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const values = await getGroup("general");
  return NextResponse.json({ values });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdminRole(request, "ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const entries: Array<{ key: string; value: Prisma.InputJsonValue }> = [];
  for (const key of ALLOWED_KEYS) {
    if (body[key] !== undefined) {
      entries.push({ key, value: body[key] as Prisma.InputJsonValue });
    }
  }
  if (entries.length === 0) {
    return NextResponse.json({ ok: true, updated: 0 });
  }
  await setSettings(entries);
  // Which keys changed, not their values (the email key is a secret).
  await logAdminAction({
    adminId: auth.id,
    action: "SETTINGS_UPDATED",
    meta: { area: "general", keys: entries.map((e) => e.key) },
  });
  return NextResponse.json({ ok: true, updated: entries.length });
}
