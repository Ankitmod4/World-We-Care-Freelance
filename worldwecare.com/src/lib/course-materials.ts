/**
 * Education: learning material (docs/features/education.md, "Learning
 * material").
 *
 * The teacher attaches material to a course, optionally to one class:
 *   • a FILE (PDF, photo, Word, PowerPoint or Excel, up to 20 MB), kept
 *     encrypted outside public/ exactly like verification documents
 *     (lib/private-files), because paid-course material must not be
 *     reachable by anyone with the address;
 *   • or a LINK (https), e.g. a video or a shared folder.
 *
 * Who sees it: the teacher, every account with an ACTIVE enrolment (a
 * student or the parent of an enrolled child) while the course is
 * PUBLISHED or ARCHIVED, and the Education team. Files open through a
 * signed link that works for five minutes (POST …/link).
 *
 * Enrolled learners are told when new material is added.
 *
 * RECORDINGS (part 9): material marked isRecording, for one class the
 * teacher marked "recorded" (learners agreed when they joined). Usually
 * a link to the video (an unlisted video, a shared drive), because video
 * files are bigger than the upload limit. Only once the class has started.
 */

import { createHash } from "crypto";
import type { CourseMaterialKind } from "@prisma/client";
import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { createManyUserNotifications, createUserNotification } from "./notifications";
import { logAdminAction } from "./admin-action-log";
import { EducationError, teacherStatus } from "./teachers";
import {
  deletePrivateFile,
  privateFileLink,
  privateStorageReady,
  sniffPrivateMime,
  writePrivateFile,
} from "./private-files";

export const MATERIAL_LIMITS = {
  perCourse: 50,
  fileMaxMb: 20,
  titleMax: 120,
  noteMax: 500,
} as const;

const OFFICE = {
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  PPTX: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

/** The file types a teacher can upload, by what the bytes really are. */
export const MATERIAL_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  OFFICE.DOCX,
  OFFICE.PPTX,
  OFFICE.XLSX,
] as const;

/** Files that open in the browser; everything else downloads. */
export function opensInline(mime: string): boolean {
  return mime === "application/pdf" || mime.startsWith("image/");
}

/**
 * What the bytes are. The name and the browser's claim are ignored.
 * Office files are zip archives; the part names inside say which kind.
 */
export function sniffMaterialMime(buf: Buffer): string | null {
  const basic = sniffPrivateMime(buf);
  if (basic) return basic;
  if (buf.length < 30 || buf.readUInt32LE(0) !== 0x04034b50) return null;
  const body = buf.toString("latin1");
  if (!body.includes("[Content_Types].xml")) return null;
  if (body.includes("word/document.xml")) return OFFICE.DOCX;
  if (body.includes("ppt/presentation.xml")) return OFFICE.PPTX;
  if (body.includes("xl/workbook.xml")) return OFFICE.XLSX;
  return null;
}

export interface CourseMaterialDto {
  id: string;
  kind: CourseMaterialKind;
  title: string;
  note: string | null;
  /** LINK: the address. FILE: null (ask for a link with POST …/link). */
  url: string | null;
  fileName: string | null;
  mime: string | null;
  bytes: number | null;
  /** FILE: true for PDFs and photos, which open in the browser. */
  opensInline: boolean;
  session: { id: string; title: string; startsAt: string } | null;
  /** The recording of its class. */
  isRecording: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CourseMaterialsResult {
  course: { id: string; slug: string; title: string; status: string };
  canManage: boolean;
  limits: typeof MATERIAL_LIMITS;
  items: CourseMaterialDto[];
}

const ROW_SELECT = {
  id: true,
  kind: true,
  title: true,
  note: true,
  url: true,
  originalName: true,
  mime: true,
  bytes: true,
  isRecording: true,
  createdAt: true,
  updatedAt: true,
  session: { select: { id: true, title: true, startsAt: true } },
} as const;

type Row = {
  id: string;
  kind: CourseMaterialKind;
  title: string;
  note: string | null;
  url: string | null;
  originalName: string | null;
  mime: string | null;
  bytes: number | null;
  isRecording: boolean;
  createdAt: Date;
  updatedAt: Date;
  session: { id: string; title: string; startsAt: Date } | null;
};

function toDto(r: Row): CourseMaterialDto {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    note: r.note,
    url: r.kind === "LINK" ? r.url : null,
    fileName: r.kind === "FILE" ? r.originalName : null,
    mime: r.kind === "FILE" ? r.mime : null,
    bytes: r.kind === "FILE" ? r.bytes : null,
    opensInline: r.kind === "FILE" && !!r.mime && opensInline(r.mime),
    session: r.session ? { id: r.session.id, title: r.session.title, startsAt: r.session.startsAt.toISOString() } : null,
    isRecording: r.isRecording,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

/* ── access ──────────────────────────────────────────────────── */

type Access = { course: { id: string; slug: string; title: string; status: string; teacherId: string }; role: "teacher" | "learner" };

async function findCourse(idOrSlug: string) {
  const c = await prisma.course.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true, slug: true, title: true, status: true, teacherId: true },
  });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  return c;
}

/** The teacher, or an account with an active enrolment in a live or archived course. Otherwise 403/404. */
async function accessFor(idOrSlug: string, userId: string): Promise<Access> {
  const c = await findCourse(idOrSlug);
  if (c.teacherId === userId) {
    await assertTeachingActive(userId);
    return { course: c, role: "teacher" };
  }
  if (c.status === "PUBLISHED" || c.status === "ARCHIVED") {
    const enrolled = await prisma.courseEnrollment.count({ where: { courseId: c.id, studentId: userId, status: "ACTIVE" } });
    if (enrolled > 0) return { course: c, role: "learner" };
  }
  throw new EducationError("Learning material is for the course's teacher and enrolled students.", 403);
}

async function teacherAccess(idOrSlug: string, userId: string) {
  const c = await findCourse(idOrSlug);
  if (c.teacherId !== userId) throw new EducationError("Only the course's teacher can do that.", 403);
  if (c.status === "REMOVED") throw new EducationError("This course was taken down by the Education team.", 403);
  await assertTeachingActive(userId);
  return c;
}

/** A teacher whose verification isn't active has no access to their courses' families. */
async function assertTeachingActive(userId: string): Promise<void> {
  if (!(await teacherStatus(userId)).verified) {
    throw new EducationError("Your teaching is paused while your teacher verification isn't active. See Settings → Verification.", 403);
  }
}

/* ── validation ──────────────────────────────────────────────── */

function cleanTitle(v: unknown): string {
  const t = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (t.length < 2) throw new EducationError("Give the material a title.");
  if (t.length > MATERIAL_LIMITS.titleMax) throw new EducationError(`Keep the title under ${MATERIAL_LIMITS.titleMax} characters.`);
  return t;
}

function cleanNote(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new EducationError("The note must be text.");
  const t = v.trim();
  if (t.length > MATERIAL_LIMITS.noteMax) throw new EducationError(`Keep the note under ${MATERIAL_LIMITS.noteMax} characters.`);
  return t || null;
}

function cleanUrl(v: unknown): string {
  if (typeof v !== "string" || !v.trim() || v.length > 500) throw new EducationError("Add the link.");
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "https:") throw new Error();
    return u.toString();
  } catch {
    throw new EducationError("The link must start with https://.");
  }
}

async function cleanSession(v: unknown, courseId: string): Promise<string | null> {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw new EducationError("Pick a class from this course.");
  const s = await prisma.courseSession.findFirst({ where: { id: v, courseId }, select: { id: true } });
  if (!s) throw new EducationError("Pick a class from this course.");
  return s.id;
}

/** A recording needs its class: one marked recorded, that has started, not cancelled. */
async function cleanRecording(isRecording: unknown, sessionId: string | null): Promise<boolean> {
  if (isRecording !== true) return false;
  if (!sessionId) throw new EducationError("Pick the class this is the recording of.");
  const s = await prisma.courseSession.findUnique({ where: { id: sessionId }, select: { recorded: true, startsAt: true, status: true } });
  if (!s || s.status === "CANCELLED") throw new EducationError("That class was cancelled.");
  if (!s.recorded) throw new EducationError("Only a class marked as recorded can have a recording. Learners agree to it when they join.");
  if (s.startsAt.getTime() > Date.now()) throw new EducationError("Add the recording once the class has taken place.");
  return true;
}

async function noBannedWords(...parts: (string | null)[]): Promise<void> {
  if (await containsBannedWord(parts.filter(Boolean).join("\n"))) {
    throw new EducationError("That contains a word that isn't allowed on World We Care. Please reword it.");
  }
}

async function roomLeft(courseId: string): Promise<void> {
  const n = await prisma.courseMaterial.count({ where: { courseId } });
  if (n >= MATERIAL_LIMITS.perCourse) {
    throw new EducationError(`A course can have up to ${MATERIAL_LIMITS.perCourse} pieces of material. Remove one first.`);
  }
}

/* ── member side ─────────────────────────────────────────────── */

export async function listMaterials(idOrSlug: string, userId: string): Promise<CourseMaterialsResult> {
  const { course, role } = await accessFor(idOrSlug, userId);
  const rows = await prisma.courseMaterial.findMany({
    where: { courseId: course.id },
    orderBy: { createdAt: "asc" },
    select: ROW_SELECT,
  });
  return {
    course: { id: course.id, slug: course.slug, title: course.title, status: course.status },
    canManage: role === "teacher" && course.status !== "REMOVED",
    limits: MATERIAL_LIMITS,
    items: rows.map(toDto),
  };
}

async function tellLearners(course: { id: string; slug: string; title: string; status: string }, title: string, recording = false) {
  if (course.status !== "PUBLISHED") return;
  const rows = await prisma.courseEnrollment.findMany({ where: { courseId: course.id, status: "ACTIVE" }, select: { studentId: true } });
  await createManyUserNotifications(
    rows.map((r) => r.studentId),
    {
      type: "COURSE_UPDATE",
      title: recording ? `A class recording is ready in "${course.title.slice(0, 60)}"` : `New material in "${course.title.slice(0, 60)}"`,
      body: title,
      actionUrl: `/education/courses/${course.slug}/materials`,
    },
  ).catch(() => undefined);
}

export async function addMaterialLink(idOrSlug: string, teacherId: string, body: Record<string, unknown>): Promise<CourseMaterialDto> {
  const c = await teacherAccess(idOrSlug, teacherId);
  const title = cleanTitle(body.title);
  const note = cleanNote(body.note);
  const url = cleanUrl(body.url);
  const sessionId = await cleanSession(body.sessionId, c.id);
  const isRecording = await cleanRecording(body.isRecording, sessionId);
  await noBannedWords(title, note);
  await roomLeft(c.id);
  const row = await prisma.courseMaterial.create({
    data: { courseId: c.id, sessionId, kind: "LINK", title, note, url, isRecording },
    select: ROW_SELECT,
  });
  await tellLearners(c, title, isRecording);
  return toDto(row);
}

export async function addMaterialFile(
  idOrSlug: string,
  teacherId: string,
  input: { buffer: Buffer; originalName: string; title: unknown; note: unknown; sessionId: unknown; isRecording?: unknown },
): Promise<CourseMaterialDto> {
  const c = await teacherAccess(idOrSlug, teacherId);
  if (!privateStorageReady()) throw new EducationError("Files can't be stored yet. Please try again later.");
  if (input.buffer.length === 0) throw new EducationError("That file is empty.");
  if (input.buffer.length > MATERIAL_LIMITS.fileMaxMb * 1024 * 1024) {
    throw new EducationError(`Files can be at most ${MATERIAL_LIMITS.fileMaxMb} MB. Share bigger files as a link.`);
  }
  const mime = sniffMaterialMime(input.buffer);
  if (!mime) throw new EducationError("Send a PDF, a photo (JPEG, PNG or WebP), or a Word, PowerPoint or Excel file.");
  const originalName = (input.originalName || "material").replace(/[\r\n"\\/]/g, "_").slice(0, 200);
  const title = cleanTitle(input.title === undefined || input.title === null || input.title === "" ? originalName.replace(/\.[a-z0-9]{1,5}$/i, "") : input.title);
  const note = cleanNote(input.note);
  const sessionId = await cleanSession(input.sessionId, c.id);
  const isRecording = await cleanRecording(input.isRecording, sessionId);
  await noBannedWords(title, note);
  await roomLeft(c.id);

  const storageKey = await writePrivateFile("course-material", input.buffer);
  try {
    const row = await prisma.courseMaterial.create({
      data: {
        courseId: c.id,
        sessionId,
        kind: "FILE",
        title,
        note,
        originalName,
        mime,
        bytes: input.buffer.length,
        sha256: createHash("sha256").update(input.buffer).digest("hex"),
        storageKey,
        isRecording,
      },
      select: ROW_SELECT,
    });
    await tellLearners(c, title, isRecording);
    return toDto(row);
  } catch (err) {
    await deletePrivateFile(storageKey);
    throw err;
  }
}

async function ownMaterial(idOrSlug: string, materialId: string, teacherId: string) {
  const c = await teacherAccess(idOrSlug, teacherId);
  const m = await prisma.courseMaterial.findFirst({ where: { id: materialId, courseId: c.id } });
  if (!m) throw new EducationError("That material isn't there any more.", 404);
  return { c, m };
}

/** Title, note, class; and the address of a link. A file can't be swapped: remove it and add the new one. */
export async function updateMaterial(
  idOrSlug: string,
  materialId: string,
  teacherId: string,
  body: Record<string, unknown>,
): Promise<CourseMaterialDto> {
  const { c, m } = await ownMaterial(idOrSlug, materialId, teacherId);
  const title = body.title === undefined ? m.title : cleanTitle(body.title);
  const note = body.note === undefined ? m.note : cleanNote(body.note);
  const sessionId = body.sessionId === undefined ? m.sessionId : await cleanSession(body.sessionId, c.id);
  const url = m.kind === "LINK" && body.url !== undefined ? cleanUrl(body.url) : m.url;
  const isRecording =
    body.isRecording !== undefined || (m.isRecording && sessionId !== m.sessionId)
      ? await cleanRecording(body.isRecording === undefined ? m.isRecording : body.isRecording, sessionId)
      : m.isRecording;
  await noBannedWords(title, note);
  const row = await prisma.courseMaterial.update({
    where: { id: m.id },
    data: { title, note, sessionId, url, isRecording },
    select: ROW_SELECT,
  });
  return toDto(row);
}

export async function deleteMaterial(idOrSlug: string, materialId: string, teacherId: string): Promise<void> {
  const { m } = await ownMaterial(idOrSlug, materialId, teacherId);
  await prisma.courseMaterial.delete({ where: { id: m.id } });
  if (m.storageKey) await deletePrivateFile(m.storageKey);
}

/** A five-minute link to open a file, for the teacher or an enrolled learner. */
export async function materialFileLink(idOrSlug: string, materialId: string, userId: string) {
  const { course } = await accessFor(idOrSlug, userId);
  const m = await prisma.courseMaterial.findFirst({ where: { id: materialId, courseId: course.id }, select: { id: true, kind: true } });
  if (!m) throw new EducationError("That material isn't there any more.", 404);
  if (m.kind !== "FILE") throw new EducationError("That material is a link; open it directly.");
  return privateFileLink(m.id, `u:${userId}`);
}

/** For the learning dashboard: how much material each course has, and the newest pieces. */
export async function materialsForLearning(courseIds: string[]) {
  if (!courseIds.length) return { counts: new Map<string, number>(), recent: [] as (CourseMaterialDto & { course: { id: string } })[] };
  const [grouped, recent] = await Promise.all([
    prisma.courseMaterial.groupBy({ by: ["courseId"], where: { courseId: { in: courseIds } }, _count: { _all: true } }),
    prisma.courseMaterial.findMany({
      where: { courseId: { in: courseIds } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { ...ROW_SELECT, courseId: true },
    }),
  ]);
  return {
    counts: new Map(grouped.map((g) => [g.courseId, g._count._all])),
    recent: recent.map((r) => ({ ...toDto(r), course: { id: r.courseId } })),
  };
}

/** How many pieces of material a course has (for the course page). */
export async function materialCount(courseId: string): Promise<number> {
  return prisma.courseMaterial.count({ where: { courseId } });
}

/* ── clean-up and export ─────────────────────────────────────── */

/** Before courses are deleted (the rows go by cascade): remove their files from disk. */
export async function deleteMaterialFilesFor(where: { courseId: string } | { teacherId: string }): Promise<void> {
  const rows = await prisma.courseMaterial.findMany({
    where: "courseId" in where ? { courseId: where.courseId, storageKey: { not: null } } : { course: { teacherId: where.teacherId }, storageKey: { not: null } },
    select: { storageKey: true },
  });
  await Promise.all(rows.map((r) => (r.storageKey ? deletePrivateFile(r.storageKey) : undefined)));
}

/** For the data export: what the teacher shared, not the files themselves. */
export async function materialsForExport(teacherId: string) {
  const rows = await prisma.courseMaterial.findMany({
    where: { course: { teacherId } },
    orderBy: { createdAt: "asc" },
    select: { courseId: true, kind: true, title: true, note: true, url: true, originalName: true, bytes: true, createdAt: true },
  });
  return rows;
}

/* ── Education team ──────────────────────────────────────────── */

export async function listMaterialsAdmin(courseId: string): Promise<CourseMaterialDto[]> {
  const c = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
  if (!c) throw new EducationError("That course isn't there.", 404);
  const rows = await prisma.courseMaterial.findMany({ where: { courseId }, orderBy: { createdAt: "asc" }, select: ROW_SELECT });
  return rows.map(toDto);
}

export async function adminMaterialLink(admin: { id: string }, courseId: string, materialId: string) {
  const m = await prisma.courseMaterial.findFirst({ where: { id: materialId, courseId }, select: { id: true, kind: true } });
  if (!m) throw new EducationError("That material isn't there any more.", 404);
  if (m.kind !== "FILE") throw new EducationError("That material is a link; open it directly.");
  return privateFileLink(m.id, `a:${admin.id}`);
}

/** Take down material that breaks the rules. The teacher is told why. */
export async function removeMaterialAdmin(admin: { id: string }, courseId: string, materialId: string, rawReason: unknown): Promise<void> {
  const reason = typeof rawReason === "string" ? rawReason.trim().slice(0, 1000) : "";
  if (reason.length < 3) throw new EducationError("Give a reason; the teacher will see it.");
  const m = await prisma.courseMaterial.findFirst({
    where: { id: materialId, courseId },
    select: { id: true, title: true, storageKey: true, course: { select: { id: true, slug: true, title: true, teacherId: true } } },
  });
  if (!m) throw new EducationError("That material isn't there any more.", 404);
  await prisma.courseMaterial.delete({ where: { id: m.id } });
  if (m.storageKey) await deletePrivateFile(m.storageKey);
  await logAdminAction({
    adminId: admin.id,
    action: "COURSE_MATERIAL_REMOVED",
    targetUserId: m.course.teacherId,
    reason,
    meta: { courseId: m.course.id, materialId: m.id, title: m.title },
    userFacingMessage: `The Education team removed "${m.title.slice(0, 60)}" from "${m.course.title.slice(0, 60)}".`,
  });
  await createUserNotification({
    userId: m.course.teacherId,
    type: "COURSE_UPDATE",
    title: `Material removed from "${m.course.title.slice(0, 60)}"`,
    body: `The Education team removed "${m.title.slice(0, 60)}": ${reason}`,
    actionUrl: `/education/courses/${m.course.slug}/materials`,
  }).catch(() => undefined);
}
