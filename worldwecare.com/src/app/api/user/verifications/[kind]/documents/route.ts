/**
 * POST /api/user/verifications/[kind]/documents
 * multipart/form-data: { file, type, label? }
 *
 * A private document for the application: PDF, JPEG, PNG or WebP, up to
 * 10 MB. Stored encrypted outside the public folder (lib/private-files).
 * Returns the whole application again.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { publicError } from "@/lib/public-error";
import { kindFromSlug } from "@/lib/verification-kinds";
import { addMyDocument } from "@/lib/verifications";
import { tooFast } from "@/lib/spam-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const kind = kindFromSlug((await params).kind);
  if (!kind) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const slow = tooFast(auth.id, "document");
  if (slow) return slow;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Send the file as multipart/form-data." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
  try {
    const item = await addMyDocument(auth.id, kind, {
      buffer: Buffer.from(await file.arrayBuffer()),
      originalName: file.name,
      type: form.get("type"),
      label: form.get("label"),
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: publicError(err, "Couldn't upload the document.") }, { status: 400 });
  }
}
