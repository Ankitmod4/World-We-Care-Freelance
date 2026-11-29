/**
 * GET /api/user/campaigns/[slug] — campaign detail for the app (was web-only):
 * body, gallery, call to action, attached articles/events, chat room, linked
 * petition and the viewer's support. PUBLISHED for everyone; the submitter
 * also sees their own PENDING / REJECTED campaign with its review note.
 * (The folder is [id] because the sibling support route takes the id.)
 */
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { getCampaignBySlug } from "@/lib/campaigns";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = await params;
  const viewer = await getCurrentUser();
  const campaign = await getCampaignBySlug(slug, viewer?.id ?? null);
  if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ campaign });
}
