/**
 * GET /api/admin/auth/me — who is signed in to the admin console.
 *
 * The app needs the role to hide actions the server would refuse
 * (owner-only team management, the DELETE endpoints MODERATOR may not
 * call). The server still enforces every gate; this is for the UI.
 * 401 when signed out or the account was deactivated.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(
    { admin: { id: auth.id, name: auth.displayName, email: auth.email, role: auth.role } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
