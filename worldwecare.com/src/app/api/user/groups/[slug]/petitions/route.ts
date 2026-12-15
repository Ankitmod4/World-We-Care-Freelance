/**
 * POST /api/user/groups/[slug]/petitions — { petitionSlug, note? }
 * A member posts a live petition into the group. One per member per
 * group per week; the 429 says when the next one is allowed.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { PETITION_COOLDOWN_DAYS, sharePetition } from "@/lib/groups";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const slow = tooFast(viewer.id, "submission");
  if (slow) return slow;
  const { slug } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;

  const result = await sharePetition({
    slug,
    petitionSlug: String(body?.petitionSlug ?? ""),
    user: { id: viewer.id, displayName: viewer.displayName },
    note: body?.note == null ? null : String(body.note),
  });
  if (result.ok) return NextResponse.json({ ok: true }, { status: 201 });

  const messages = {
    NOT_FOUND: "This group isn't available.",
    NOT_MEMBER: "Join the group to post a petition in it.",
    PETITION: "Only petitions that are live and still taking signatures can be posted.",
    ALREADY: "This petition is already in the group.",
    COOLDOWN: `You can post one petition a week in each group (every ${PETITION_COOLDOWN_DAYS} days).`,
  };
  const status = result.error === "COOLDOWN" ? 429 : result.error === "NOT_FOUND" ? 404 : 400;
  return NextResponse.json({ error: messages[result.error], code: result.error, nextAt: result.nextAt ?? null }, { status });
}
