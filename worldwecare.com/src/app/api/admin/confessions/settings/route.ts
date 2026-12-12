/** GET / PUT /api/admin/confessions/settings — { requireApproval: boolean }. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getConfessionSettings, saveConfessionSettings } from "@/lib/confessions-admin";
import { confessionAdminError } from "@/lib/confession-admin-route";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await getConfessionSettings());
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const b = (await request.json().catch(() => ({}))) as { requireApproval?: unknown };
  try {
    return NextResponse.json(await saveConfessionSettings(auth.id, b));
  } catch (err) {
    return confessionAdminError(err);
  }
}
