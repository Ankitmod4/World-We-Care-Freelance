/**
 * GET /api/user/library/[slug] — one theme with its long `about` text and the
 * viewer's follow state (was web-only). Active themes only.
 * (The folder is [id] because the sibling follow route takes the theme id.)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getLibraryThemeBySlug } from "@/lib/library";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { id: slug } = await params;
  const theme = await getLibraryThemeBySlug(slug, auth.id);
  if (!theme) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ theme });
}
