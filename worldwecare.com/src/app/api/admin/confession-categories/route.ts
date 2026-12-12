/** GET list / POST create confession categories (admin). */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { createCategory, listCategories } from "@/lib/post-categories";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ categories: await listCategories("confession") });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const cat = await createCategory("confession", {
      name: typeof b.name === "string" ? b.name : "",
      description: typeof b.description === "string" ? b.description : null,
      emoji: typeof b.emoji === "string" ? b.emoji : null,
      sortOrder: typeof b.sortOrder === "number" ? b.sortOrder : undefined,
    });
    return NextResponse.json({ ok: true, ...cat }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Create failed") },
      { status: 400 },
    );
  }
}
