/**
 * POST /api/user/upload
 *
 * multipart/form-data: { file: File }
 * Response: { ok, url, thumbUrl?, width?, height? } | { ok: false, error }
 *
 * Signed-in users only. Images land under the "posts" category
 * (public/uploads/posts/...). Type + size validation lives in
 * uploadFile() and is driven by the admin storage settings, so the
 * user and admin upload paths stay consistent.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { IMAGE_MIME_TYPES, uploadFile } from "@/lib/upload";
import { getSetting } from "@/lib/settings";
import { DEFAULT_MAX_FILE_MB } from "@/lib/upload-limits";
import { tooFast } from "@/lib/spam-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — the image limits, so apps can check a file before sending it. */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const maxMB = await getSetting<number>("storage.maxFileMB", DEFAULT_MAX_FILE_MB);
  return NextResponse.json({ maxMB, mimeTypes: IMAGE_MIME_TYPES });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "image");
  if (slow) return slow;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Request must be multipart/form-data" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const result = await uploadFile(buf, file.name, file.type, "posts", {
    id: auth.id,
    kind: "USER",
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }
  return NextResponse.json({
    ok: true,
    url: result.url,
    thumbUrl: result.thumbUrl ?? null,
    width: result.width ?? null,
    height: result.height ?? null,
  });
}
