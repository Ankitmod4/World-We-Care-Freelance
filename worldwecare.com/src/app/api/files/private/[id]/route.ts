/**
 * GET /api/files/private/[id]?exp=&v=&sig=
 *
 * Serves one private document, decrypted, to whoever holds a link
 * minted for it in the last five minutes (lib/private-files). The
 * routes that mint links decide who may see what and log admin views;
 * this one only checks the signature, so it needs no session: a phone
 * can open it in the system browser, which has no cookies.
 *
 * Never cached, never indexed, never framed, and nothing on the page
 * can run: a document is shown, not executed.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { checkPrivateFileLink, readPrivateFile } from "@/lib/private-files";
import { opensInline } from "@/lib/course-materials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function gone(status: number, message: string) {
  return new NextResponse(message, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" } });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sp = request.nextUrl.searchParams;
  if (!checkPrivateFileLink(id, sp.get("exp"), sp.get("v"), sp.get("sig"))) {
    return gone(403, "This link has expired. Go back and open the document again.");
  }
  // A verification document, a course's learning material (lib/course-materials), or handed-in work.
  const doc =
    (await prisma.verificationDocument.findUnique({
      where: { id },
      select: { storageKey: true, mime: true, originalName: true },
    })) ??
    (await prisma.courseMaterial
      .findUnique({ where: { id }, select: { storageKey: true, mime: true, originalName: true } })
      .then((m) => (m?.storageKey && m.mime ? { storageKey: m.storageKey, mime: m.mime, originalName: m.originalName || "material" } : null))) ??
    // Work a learner handed in (lib/course-assignments).
    (await prisma.assignmentSubmission
      .findUnique({ where: { id }, select: { storageKey: true, mime: true, originalName: true } })
      .then((m) => (m?.storageKey && m.mime ? { storageKey: m.storageKey, mime: m.mime, originalName: m.originalName || "work" } : null)));
  if (!doc) return gone(404, "This document no longer exists.");
  const bytes = await readPrivateFile(doc.storageKey);
  if (!bytes) return gone(410, "This document can't be opened any more. Ask the member to upload it again.");

  const asciiName = doc.originalName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...HEADERS,
      "Content-Type": doc.mime,
      "Content-Length": String(bytes.length),
      // PDFs and photos open in the browser; Office files download.
      "Content-Disposition": `${opensInline(doc.mime) ? "inline" : "attachment"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(doc.originalName)}`,
      // Images: nothing may load or run. PDFs open in the browser's own viewer.
      "Content-Security-Policy": doc.mime === "application/pdf" ? "frame-ancestors 'none'" : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    },
  });
}
