/**
 * Lesson videos: a teacher uploads a video as course material (kind
 * VIDEO). It is converted by the normal pipeline (lib/video, category
 * "lessons"), but the converted MP4 and its poster live OUTSIDE public/
 * (in the private store, lib/private-files' root, under lesson-videos/)
 * and are only ever streamed by GET /api/user/education/lesson-videos/[assetId].
 *
 * Who may watch: the course's teacher (while their teaching is active),
 * accounts with an ACTIVE enrolment in a live or archived course (a
 * learner, or the parent of an enrolled child), and admins with
 * education.manage. Exactly the rule for the rest of the material.
 *
 * How a player gets in:
 *   • the website's <video> sends the member's (or admin's) cookie;
 *   • the app's native player (expo-video) can't be relied on to carry the
 *     app's cookie, so the app asks POST …/materials/[id]/link for a signed
 *     address minted for that member (LINK_TTL_SECONDS). Every request on
 *     it checks the member's access again, so a lost enrolment stops it.
 *
 * Files are not encrypted on disk (unlike documents): a 500 MB video has to
 * be served in byte ranges, which an AES-GCM file can't be without
 * decrypting it whole. They are protected by never being under public/.
 *
 * Server-only.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { prisma } from "./db";
import { getCurrentUser } from "./user-auth";
import { getCurrentAdmin, hasPermission } from "./admin-auth";
import { courseAccess } from "./course-access";
import { isStale, nudge, stageMessage, videoDirsFor, LESSON_VIDEO_CATEGORY } from "./video";

export { LESSON_VIDEO_CATEGORY };

/** A lesson video can be up to this big, whatever storage.maxVideoMB says for other videos. */
export const LESSON_VIDEO_MAX_MB = 500;

/** A signed address works this long: long enough to watch a long lesson and seek in it. */
export const LINK_TTL_SECONDS = 6 * 3600;

/* ── what the apps see ──────────────────────────────────────── */

export interface LessonVideoInfo {
  status: "UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED";
  /** Conversion progress, 0–100. */
  percent: number;
  /** Plain words for where the conversion is ("Converting so it plays on every device…"). */
  message: string;
  /** Why the conversion failed (the teacher removes it and uploads again). */
  error: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  /**
   * READY: where it plays for a signed-in browser (the cookie is the
   * permission). The app asks POST …/materials/[materialId]/link instead.
   */
  streamUrl: string | null;
  /** READY with a poster frame: the same, for the thumbnail. */
  posterUrl: string | null;
}

export function streamPath(assetId: string): string {
  return `/api/user/education/lesson-videos/${encodeURIComponent(assetId)}`;
}

/** Conversion state for each asset id (missing ids are left out). Restarts work a deploy interrupted. */
export async function lessonVideoInfo(assetIds: string[]): Promise<Map<string, LessonVideoInfo>> {
  const out = new Map<string, LessonVideoInfo>();
  if (!assetIds.length) return out;
  const rows = await prisma.videoAsset.findMany({ where: { id: { in: assetIds } } });
  for (const a of rows) {
    if (a.status === "QUEUED" || isStale(a.status, a.heartbeatAt)) void nudge(a.id).catch(() => undefined);
    const ready = a.status === "READY";
    out.set(a.id, {
      status: a.status as LessonVideoInfo["status"],
      percent: ready ? 100 : a.percent,
      message:
        ready ? "Ready" : a.status === "FAILED" ? "Something went wrong" : a.status === "QUEUED" ? "Waiting for a slot…" : stageMessage(a.stage),
      error: a.status === "FAILED" ? a.error : null,
      durationSec: a.durationSec,
      width: a.width,
      height: a.height,
      streamUrl: ready ? streamPath(a.id) : null,
      posterUrl: ready ? `${streamPath(a.id)}/poster` : null,
    });
  }
  return out;
}

/* ── signed addresses (for the app's player) ─────────────────── */

function linkKey(): Buffer {
  const raw = process.env.DOCUMENTS_SECRET?.trim() || process.env.USER_SESSION_SECRET?.trim();
  if (!raw) throw new Error("Set USER_SESSION_SECRET on the server.");
  return createHash("sha256").update(`wwc-lesson-video-v1:${raw}`).digest();
}

function signature(assetId: string, exp: number, viewer: string): string {
  return createHmac("sha256", linkKey()).update(`${assetId}.${exp}.${viewer}`).digest("base64url");
}

/** A signed address for one member ("u:<userId>"); the caller has already checked they may watch. */
export function lessonVideoLink(assetId: string, userId: string): { url: string; posterUrl: string; expiresAt: string } {
  const viewer = `u:${userId}`;
  const exp = Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS;
  const q = new URLSearchParams({ exp: String(exp), v: viewer, sig: signature(assetId, exp, viewer) }).toString();
  return { url: `${streamPath(assetId)}?${q}`, posterUrl: `${streamPath(assetId)}/poster?${q}`, expiresAt: new Date(exp * 1000).toISOString() };
}

/** The member a genuine, unexpired signed address was minted for, or null. */
function signedViewer(assetId: string, sp: URLSearchParams): string | null {
  const exp = sp.get("exp");
  const viewer = sp.get("v");
  const sig = sp.get("sig");
  if (!exp || !viewer || !sig || !/^\d{1,12}$/.test(exp) || !viewer.startsWith("u:")) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  let want: Buffer;
  try {
    want = Buffer.from(signature(assetId, Number(exp), viewer));
  } catch {
    return null;
  }
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want) ? viewer.slice(2) : null;
}

/* ── access ─────────────────────────────────────────────────── */

async function memberMayWatch(courseId: string, userId: string): Promise<boolean> {
  try {
    await courseAccess(courseId, userId);
    return true;
  } catch {
    return false;
  }
}

/**
 * May whoever sent this request watch the lesson video? A signed address
 * (checked again against the member's access), else the member's
 * session, else an admin session with education.manage.
 */
export async function lessonVideoAccess(assetId: string, request: Request): Promise<"ok" | 401 | 403 | 404> {
  const m = await prisma.courseMaterial.findUnique({ where: { videoAssetId: assetId }, select: { courseId: true, kind: true } });
  if (!m || m.kind !== "VIDEO") return 404;
  const sp = new URL(request.url).searchParams;
  if (sp.has("sig")) {
    const userId = signedViewer(assetId, sp);
    if (!userId) return 403;
    return (await memberMayWatch(m.courseId, userId)) ? "ok" : 403;
  }
  const user = await getCurrentUser();
  if (user && (await memberMayWatch(m.courseId, user.id))) return "ok";
  const admin = await getCurrentAdmin();
  if (admin && hasPermission(admin, "education.manage")) return "ok";
  return user || admin ? 403 : 401;
}

/* ── streaming ──────────────────────────────────────────────── */

const BASE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'",
};

function plain(status: number, message: string, extra: Record<string, string> = {}): Response {
  return new Response(message, { status, headers: { ...BASE_HEADERS, "Content-Type": "text/plain; charset=utf-8", ...extra } });
}

/** One byte range from a Range header ("bytes=0-", "bytes=100-199", "bytes=-500"), or "bad" when it can't be met. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | "bad" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  // Several ranges or another unit: answer with the whole file, as RFC 9110 allows.
  if (!m) return null;
  const [, a, b] = m;
  if (!a && !b) return "bad";
  let start: number;
  let end: number;
  if (!a) {
    const n = Number(b);
    if (n <= 0) return "bad";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(a);
    end = b ? Math.min(Number(b), size - 1) : size - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return "bad";
  return { start, end };
}

/**
 * Serves the converted MP4 (or its poster) of a READY lesson video, with
 * HTTP Range support so players can seek. The caller has checked access.
 */
export async function serveLessonVideo(assetId: string, request: Request, which: "video" | "poster"): Promise<Response> {
  if (!/^[a-z0-9]{10,40}$/i.test(assetId)) return plain(404, "Not found.");
  const asset = await prisma.videoAsset.findUnique({ where: { id: assetId }, select: { status: true, category: true } });
  if (!asset || asset.category !== LESSON_VIDEO_CATEGORY) return plain(404, "Not found.");
  if (asset.status !== "READY") return plain(409, "This video is still being prepared.");
  const { dir } = videoDirsFor(LESSON_VIDEO_CATEGORY);
  const file = path.join(dir, which === "poster" ? `${assetId}.jpg` : `${assetId}.mp4`);
  let size: number;
  try {
    size = (await fs.stat(file)).size;
  } catch {
    return plain(404, which === "poster" ? "No thumbnail." : "This video's file is missing.");
  }
  const type = which === "poster" ? "image/jpeg" : "video/mp4";
  const head = request.method === "HEAD";
  const range = which === "video" ? parseRange(request.headers.get("range"), size) : null;
  if (range === "bad") return plain(416, "Range not satisfiable.", { "Content-Range": `bytes */${size}` });

  const start = range ? range.start : 0;
  const end = range ? range.end : size - 1;
  const headers: Record<string, string> = {
    ...BASE_HEADERS,
    "Content-Type": type,
    "Content-Length": String(size === 0 ? 0 : end - start + 1),
    "Accept-Ranges": "bytes",
    "Content-Disposition": "inline",
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  if (head || size === 0) return new Response(null, { status: range ? 206 : 200, headers });

  const stream = createReadStream(file, { start, end });
  // Stop reading from disk when the player goes away mid-range (every seek does this).
  request.signal?.addEventListener("abort", () => stream.destroy(), { once: true });
  return new Response(Readable.toWeb(stream) as unknown as ReadableStream, { status: range ? 206 : 200, headers });
}

/** The GET/HEAD handler shared by the video and poster routes. */
export async function lessonVideoResponse(request: Request, assetId: string, which: "video" | "poster"): Promise<Response> {
  const access = await lessonVideoAccess(assetId, request);
  if (access === 401) return plain(401, "Sign in to watch this lesson.");
  if (access === 403) return plain(403, "Lesson videos are for the course's teacher and enrolled students.");
  if (access === 404) return plain(404, "That video isn't there any more.");
  return serveLessonVideo(assetId, request, which);
}
