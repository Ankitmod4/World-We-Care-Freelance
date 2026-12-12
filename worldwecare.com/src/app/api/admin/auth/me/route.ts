/**
 * GET /api/admin/auth/me — who is signed in to the admin console.
 *
 * The app needs the admin's access to hide what the server would
 * refuse: `isSuperAdmin` (the team and roles) and `permissions` (what
 * their roles allow — keys from src/lib/admin-permissions.ts). The
 * server still enforces every gate; this is for the UI. `role` stays
 * for older app builds.
 * 401 when signed out or the account was deactivated.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(
    {
      admin: {
        id: auth.id,
        name: auth.displayName,
        email: auth.email,
        role: auth.role,
        isSuperAdmin: auth.isSuperAdmin,
        permissions: auth.permissions,
        roles: auth.roles,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
