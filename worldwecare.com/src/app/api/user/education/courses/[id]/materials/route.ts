/**
 * GET  /api/user/education/courses/[id]/materials → CourseMaterialsResult
 *      The teacher and enrolled learners (a student, or the parent of an enrolled child).
 * POST /api/user/education/courses/[id]/materials → { item } (201), teacher only:
 *      • multipart/form-data { file, title?, note?, sessionId?, isRecording?: "1" }: a file (PDF, photo,
 *        Word, PowerPoint, Excel; up to 20 MB), stored encrypted;
 *      • JSON { title, url, note?, sessionId?, isRecording? }: an https link. isRecording marks the
 *        recording of a class marked recorded (it must have started).
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { addMaterialFile, addMaterialLink, listMaterials } from "@/lib/course-materials";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await listMaterials((await params).id, auth.id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return eduError(err);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "material");
  if (slow) return slow;
  const { id } = await params;
  try {
    if ((request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return NextResponse.json({ error: "Send the file as multipart/form-data." }, { status: 400 });
      }
      const file = form.get("file");
      if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
      const item = await addMaterialFile(id, auth.id, {
        buffer: Buffer.from(await file.arrayBuffer()),
        originalName: file.name,
        title: form.get("title"),
        note: form.get("note"),
        sessionId: form.get("sessionId"),
        isRecording: form.get("isRecording") === "1" || form.get("isRecording") === "true",
      });
      return NextResponse.json({ item }, { status: 201 });
    }
    return NextResponse.json({ item: await addMaterialLink(id, auth.id, await bodyOf(request)) }, { status: 201 });
  } catch (err) {
    return eduError(err);
  }
}
