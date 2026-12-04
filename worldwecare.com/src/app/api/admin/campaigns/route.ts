/** GET list · POST create. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  createCampaign,
  listAdminCampaigns,
  type CampaignStatusValue,
  type CampaignWriteInput,
} from "@/lib/campaigns-admin";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

const CAMPAIGN_STATUSES = ["PENDING", "DRAFT", "PUBLISHED", "REJECTED", "ARCHIVED"] as const;

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const sp = request.nextUrl.searchParams;
  const raw = sp.get("status");
  // The uncategorised backlog, matching the web page's
  // `?status=UNCATEGORISED` tab. `uncategorised=1` is accepted too and
  // can be combined with a real status.
  const uncategorised =
    raw === "UNCATEGORISED" || sp.get("uncategorised") === "1" || sp.get("uncategorised") === "true";
  // Unknown statuses fall back to ALL instead of reaching Prisma (500).
  const status: CampaignStatusValue | "ALL" =
    raw && (CAMPAIGN_STATUSES as readonly string[]).includes(raw) ? (raw as CampaignStatusValue) : "ALL";
  return NextResponse.json({ campaigns: await listAdminCampaigns({ status, uncategorised }) });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const body = (await request.json().catch(() => ({}))) as CampaignWriteInput;
  try {
    const campaign = await createCampaign(body, auth.id);
    return NextResponse.json({ ok: true, ...campaign }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Create failed") },
      { status: 400 },
    );
  }
}
