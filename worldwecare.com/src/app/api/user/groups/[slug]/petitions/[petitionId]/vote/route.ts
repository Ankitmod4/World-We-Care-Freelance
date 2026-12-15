/**
 * POST /api/user/groups/[slug]/petitions/[petitionId]/vote — { support: boolean }
 * A member votes on a petition posted into the group. Two thirds of the
 * members supporting it backs it (lib/groups.ts, rule 6).
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { voteOnPetition } from "@/lib/groups";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string; petitionId: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { slug, petitionId } = await params;
  const body = (await request.json().catch(() => null)) as { support?: unknown } | null;
  if (typeof body?.support !== "boolean") return NextResponse.json({ error: "Say whether you support it." }, { status: 400 });

  const result = await voteOnPetition(slug, petitionId, viewer.id, body.support);
  if (result.ok) return NextResponse.json(result);
  const messages = {
    NOT_FOUND: "This petition isn't in the group any more.",
    NOT_MEMBER: "Join the group to vote.",
    CLOSED: "The group already backs this petition.",
  };
  const status = result.error === "NOT_FOUND" ? 404 : result.error === "NOT_MEMBER" ? 403 : 409;
  return NextResponse.json({ error: messages[result.error], code: result.error }, { status });
}
