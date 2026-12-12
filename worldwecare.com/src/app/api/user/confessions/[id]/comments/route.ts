/** GET the thread on a confession · POST { body, isAnonymous?, parentId? } a comment or a reply. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { addConfessionComment, listConfessionComments } from "@/lib/confession-comments";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  return NextResponse.json({ comments: await listConfessionComments(id, auth.id) });
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "comment");
  if (slow) return slow;
  const { id } = await params;
  const b = (await request.json().catch(() => ({}))) as { body?: unknown; isAnonymous?: unknown; parentId?: unknown };
  try {
    return NextResponse.json(
      await addConfessionComment({
        confessionId: id,
        userId: auth.id,
        displayName: auth.displayName,
        avatarUrl: auth.avatarUrl,
        body: typeof b.body === "string" ? b.body : "",
        isAnonymous: b.isAnonymous === true,
        parentId: typeof b.parentId === "string" ? b.parentId : null,
      }),
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't post that.") }, { status: 400 });
  }
}
