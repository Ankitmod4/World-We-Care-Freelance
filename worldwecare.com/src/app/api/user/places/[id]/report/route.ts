/** POST — a member tells us this listing is wrong. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { isReportKind, reportPlace } from "@/lib/place-reports";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "report");
  if (slow) return slow;
  const { id } = await params;

  const body = (await request.json().catch(() => ({}))) as { kind?: unknown; notes?: unknown };
  if (!isReportKind(body.kind)) {
    return NextResponse.json({ error: "Pick what's wrong" }, { status: 400 });
  }

  try {
    return NextResponse.json(
      await reportPlace({
        placeId: id,
        kind: body.kind,
        notes: typeof body.notes === "string" ? body.notes : null,
        user: { id: auth.id, displayName: auth.displayName },
      }),
    );
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Could not send that") },
      { status: 400 },
    );
  }
}
