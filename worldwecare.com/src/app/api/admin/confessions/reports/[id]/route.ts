/**
 * POST /api/admin/confessions/reports/[id] — { action: resolve|dismiss, resolution?, takeDown? }
 * `takeDown` (resolve only) also removes the reported confession or
 * comment, which closes every other open report on it.
 * → { status, takenDown, confessionId }
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { closeConfessionReport } from "@/lib/confessions-admin";
import { confessionAdminError } from "@/lib/confession-admin-route";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { action?: unknown; resolution?: unknown; takeDown?: unknown };
  if (b.action !== "resolve" && b.action !== "dismiss") return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  try {
    return NextResponse.json(
      await closeConfessionReport({ adminId: auth.id, id, action: b.action, resolution: b.resolution, takeDown: b.takeDown === true }),
    );
  } catch (err) {
    return confessionAdminError(err);
  }
}
