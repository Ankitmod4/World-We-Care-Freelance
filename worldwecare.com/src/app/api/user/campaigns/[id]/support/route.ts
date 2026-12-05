/** POST — set "I support this". Body `{ supporting: boolean }`; an empty body flips it (older apps). */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { toggleCampaignSupport } from "@/lib/campaigns";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "react");
  if (slow) return slow;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { supporting?: unknown };
  try {
    return NextResponse.json(await toggleCampaignSupport(id, auth.id, typeof body.supporting === "boolean" ? body.supporting : undefined));
  } catch {
    return NextResponse.json({ error: "Could not update" }, { status: 400 });
  }
}
