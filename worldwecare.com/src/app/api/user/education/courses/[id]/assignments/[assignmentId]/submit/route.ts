/**
 * POST /api/user/education/courses/[id]/assignments/[assignmentId]/submit — an enrolled learner (a parent for their child):
 *      • JSON { learner?, text?, answers?: number[], removeFile? }
 *      • multipart/form-data { learner?, text?, file? } (PDF, photo, Word, PowerPoint or Excel, up to 20 MB)
 *      → { item } (the assignment, with "mine"). A quiz is marked at once and can be answered once; written work can
 *      be handed in again until the teacher reviews it.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";
import { submitAssignment } from "@/lib/course-assignments";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string; assignmentId: string }> }) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  const { id, assignmentId } = await params;
  try {
    if ((request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return NextResponse.json({ error: "Send the work as multipart/form-data." }, { status: 400 });
      }
      const file = form.get("file");
      return NextResponse.json({
        item: await submitAssignment(id, assignmentId, auth, {
          learner: form.get("learner") ?? undefined,
          text: form.get("text") ?? undefined,
          file: file instanceof File ? { buffer: Buffer.from(await file.arrayBuffer()), originalName: file.name } : null,
          removeFile: form.get("removeFile") === "1",
        }),
      });
    }
    const b = await request.json().catch(() => ({}));
    const body = b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
    return NextResponse.json({
      item: await submitAssignment(id, assignmentId, auth, { learner: body.learner, text: body.text, answers: body.answers, removeFile: body.removeFile === true }),
    });
  } catch (err) {
    return eduError(err);
  }
}
