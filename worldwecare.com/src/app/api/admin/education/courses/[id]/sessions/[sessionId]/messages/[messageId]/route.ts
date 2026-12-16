/**
 * POST /api/admin/education/courses/[id]/sessions/[sessionId]/messages/[messageId] { action: "hide" | "show" }
 *      → AdminClassroom. Hides a class chat message from the students (the teacher still sees it, marked),
 *      or shows it again: the same hiddenAt the teacher uses.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { bodyOf, eduError } from "@/lib/education-route";
import { setClassMessageHiddenAdmin } from "@/lib/classroom";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; sessionId: string; messageId: string }> }) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id, sessionId, messageId } = await params;
  try {
    const b = await bodyOf(request);
    if (b.action !== "hide" && b.action !== "show") return NextResponse.json({ error: "Choose hide or show." }, { status: 400 });
    return NextResponse.json(await setClassMessageHiddenAdmin(id, sessionId, messageId, b.action === "hide"));
  } catch (err) {
    return eduError(err);
  }
}
