/**
 * GET    /api/user/submissions/[kind]/[id] — its values, to fill the form.
 * DELETE /api/user/submissions/[kind]/[id] — delete it, or cancel / close /
 *        withdraw it once it's public. → { ok, action }
 *
 * To save an edit, POST to the create route with `editId`.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { endSubmission, getMySubmission, isSubmissionKind } from "@/lib/submissions";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ kind: string; id: string }> };

async function handle(request: NextRequest, { params }: Ctx, run: typeof getMySubmission | typeof endSubmission) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { kind, id } = await params;
  if (!isSubmissionKind(kind)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json({ ok: true, ...(await run(kind, id, auth.id)) });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "That didn't work.") }, { status: 400 });
  }
}

export const GET = (request: NextRequest, ctx: Ctx) => handle(request, ctx, getMySubmission);
export const DELETE = (request: NextRequest, ctx: Ctx) => handle(request, ctx, endSubmission);
