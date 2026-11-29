/**
 * GET /api/user/library/clips/[id]?theme=<themeSlug> — the clip page for the
 * app (was web-only): the clip with the viewer's reaction/save, prev/next in
 * the theme's order (no wrap), "3 of 12", and a 6-clip "next up" strip that
 * wraps. Counts a view, like the web page.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getClipPage, recordClipView } from "@/lib/library";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const themeSlug = request.nextUrl.searchParams.get("theme");
  if (!themeSlug) return NextResponse.json({ error: "theme required" }, { status: 400 });
  const page = await getClipPage(themeSlug, id, auth.id);
  if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });
  void recordClipView(id);
  return NextResponse.json(page);
}
