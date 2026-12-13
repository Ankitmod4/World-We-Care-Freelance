/** GET — active live-stream categories, with what's on in each. */
import { NextResponse } from "next/server";
import { listPublicCategories } from "@/lib/live-categories";
import { getCurrentUser } from "@/lib/user-auth";
import { verifiedKinds } from "@/lib/verifications";

export const dynamic = "force-dynamic";

export async function GET() {
  // Public, like the live list itself: the filter chips have to render
  // for a signed-out visitor or the taxonomy is invisible to exactly
  // the person still deciding whether to join.
  try {
    // Signed in, each category also says whether this member may
    // broadcast in it, so the picker can grey out the ones they can't.
    const viewer = await getCurrentUser();
    const kinds = viewer ? await verifiedKinds(viewer.id) : null;
    return NextResponse.json({ categories: await listPublicCategories(kinds) });
  } catch {
    // An empty list degrades the picker to "no categories yet" rather
    // than breaking the page someone is trying to broadcast from.
    return NextResponse.json({ categories: [] });
  }
}
