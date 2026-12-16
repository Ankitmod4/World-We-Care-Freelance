/**
 * POST /api/admin/users/[id]/status
 *
 * Handles the four moderation state transitions on one endpoint so
 * the client only needs to know one URL:
 *
 *   body: { action: "activate" | "deactivate" | "ban" | "unban", reason? }
 */

import { NextRequest, NextResponse } from "next/server";
import { hasPermission, requireAdmin } from "@/lib/admin-auth";
import {
  banUserAdmin,
  setActiveAdmin,
  suspendUserAdmin,
  unbanUserAdmin,
  unsuspendUserAdmin,
} from "@/lib/users-admin";
import { publicError } from "@/lib/public-error";

const ACTIONS = new Set(["activate", "deactivate", "ban", "unban", "suspend", "unsuspend"] as const);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    reason?: string;
    /** For "suspend": 1–365. */
    days?: number;
  };
  const action = body.action ?? "";
  if (!ACTIONS.has(action as "activate" | "deactivate" | "ban" | "unban" | "suspend" | "unsuspend")) {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  const reason = (body.reason ?? "").trim() || undefined;
  // "Suspend members" covers suspending and lifting it; the rest needs "Manage members".
  if (action !== "suspend" && action !== "unsuspend" && !hasPermission(auth, "members.manage")) {
    return NextResponse.json({ error: "Your role can suspend members, not ban or deactivate them." }, { status: 403 });
  }

  try {
    if (action === "ban") {
      if (!reason) {
        return NextResponse.json(
          { error: "A reason is required to ban an account." },
          { status: 400 },
        );
      }
      const user = await banUserAdmin(auth.id, id, reason);
      return NextResponse.json({ item: user });
    }
    if (action === "suspend") {
      if (!reason) {
        return NextResponse.json({ error: "A reason is required to suspend an account." }, { status: 400 });
      }
      return NextResponse.json({ item: await suspendUserAdmin(auth.id, id, Number(body.days), reason) });
    }
    if (action === "unsuspend") {
      return NextResponse.json({ item: await unsuspendUserAdmin(auth.id, id, reason) });
    }
    if (action === "unban") {
      const user = await unbanUserAdmin(auth.id, id, reason);
      return NextResponse.json({ item: user });
    }
    const user = await setActiveAdmin(
      auth.id,
      id,
      action === "activate",
      reason,
    );
    return NextResponse.json({ item: user });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Action failed") },
      { status: 400 },
    );
  }
}
