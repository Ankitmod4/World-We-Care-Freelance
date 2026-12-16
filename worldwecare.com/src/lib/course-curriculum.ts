/**
 * Education: a course's curriculum (modules, lessons and classes) and
 * self-paced learning.
 *
 *  • MODULES group the course into parts, in the teacher's order. Each
 *    holds LESSONS (in order) and dated CLASSES (CourseSession.moduleId,
 *    in date order). Deleting a module keeps its lessons and classes;
 *    they move to "Other lessons".
 *  • A LESSON is text, optionally with one of the course's materials (a
 *    lesson video, a file or a link) and how many minutes it takes.
 *    Learners mark it done (LessonCompletion, per enrolment: a parent marks
 *    for an enrolled child, choosing the learner like everywhere else).
 *  • Course.pacing: SCHEDULED (dated classes) or SELF_PACED (lessons at
 *    your own pace). A self-paced course needs at least one lesson to be
 *    sent for review (lib/courses submitCourse), and counts as completed
 *    once all its lessons are done (lib/learning-progress).
 *
 * Who sees what: the outline (module and lesson titles, classes) is shown
 * to anyone who can see the course page; opening a lesson and marking it
 * done is for the teacher and accounts with an ACTIVE enrolment, as with
 * the rest of the material (lib/course-access).
 *
 * Every teacher write answers with the whole curriculum again.
 */

import type { CourseMaterialKind, CoursePacing, CourseSessionStatus } from "@prisma/client";
import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { EducationError, teacherStatus } from "./teachers";
import { SELF } from "./families";
import { courseAccess, pickLearner, teacherCourse, type LearnerRow } from "./course-access";
import { materialDto, type CourseMaterialDto } from "./course-materials";

export const CURRICULUM_LIMITS = {
  modulesMax: 50,
  lessonsMax: 300,
  titleMin: 2,
  titleMax: 160,
  summaryMax: 2000,
  bodyMax: 20000,
  minutesMax: 600,
} as const;

/* ── shapes ─────────────────────────────────────────────────── */

export interface CurriculumLesson {
  id: string;
  moduleId: string | null;
  title: string;
  durationMin: number | null;
  /** What comes with it (a lesson video, a file or a link), or null. */
  material: { id: string; kind: CourseMaterialKind; title: string } | null;
  /** Learners: the chosen learner has done it. Null for the teacher and visitors. */
  done: boolean | null;
}

export interface CurriculumClass {
  id: string;
  moduleId: string | null;
  title: string;
  startsAt: string;
  durationMin: number;
  /** COMPLETED once its end has passed. */
  status: CourseSessionStatus;
  /** Learners: the chosen learner joined it. Null for the teacher and visitors. */
  attended: boolean | null;
}

export interface CurriculumModule {
  id: string;
  title: string;
  summary: string | null;
  lessons: CurriculumLesson[];
  classes: CurriculumClass[];
}

export interface CurriculumProgress {
  done: number;
  total: number;
  /** done / total, 0–100. */
  percent: number;
}

export interface CourseCurriculum {
  course: { id: string; slug: string; title: string; status: string; pacing: CoursePacing };
  role: "teacher" | "learner" | "visitor";
  /** The teacher can add, change, reorder and remove. */
  canManage: boolean;
  /** The teacher and enrolled learners can open lessons. */
  canOpen: boolean;
  /** The viewer's enrolled learners (themself and/or children). Empty unless a learner. */
  learners: { key: string; name: string; isChild: boolean }[];
  /** Whose ticks are shown ("self" or a child's id). Null unless a learner. */
  learnerKey: string | null;
  modules: CurriculumModule[];
  /** Lessons and classes in no module. */
  loose: { lessons: CurriculumLesson[]; classes: CurriculumClass[] };
  /** Lessons done by the chosen learner. Null unless a learner. */
  progress: CurriculumProgress | null;
  limits: typeof CURRICULUM_LIMITS;
}

export interface LessonDetail {
  course: { id: string; slug: string; title: string; status: string; pacing: CoursePacing };
  lesson: {
    id: string;
    title: string;
    body: string | null;
    durationMin: number | null;
    module: { id: string; title: string } | null;
    /** The material shown with it: a lesson video plays in place; files open through a link. */
    material: CourseMaterialDto | null;
  };
  canManage: boolean;
  learners: { key: string; name: string; isChild: boolean }[];
  learnerKey: string | null;
  /** Null for the teacher. */
  done: boolean | null;
  /** The lessons before and after it, in curriculum order. */
  prev: { id: string; title: string } | null;
  next: { id: string; title: string } | null;
  progress: CurriculumProgress | null;
}

/* ── reading ────────────────────────────────────────────────── */

type Viewer = {
  course: { id: string; slug: string; title: string; status: string; teacherId: string; pacing: CoursePacing };
  role: "teacher" | "learner" | "visitor";
  learners: LearnerRow[];
};

async function viewerOf(idOrSlug: string, userId: string | null): Promise<Viewer> {
  const c = await prisma.course.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true, slug: true, title: true, status: true, teacherId: true, pacing: true },
  });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  if (userId) {
    try {
      const a = await courseAccess(c.id, userId);
      return { course: c, role: a.role, learners: a.learners };
    } catch {
      /* not the teacher (or paused) and not enrolled: a visitor */
    }
  }
  if (c.status === "PUBLISHED" && (await teacherStatus(c.teacherId)).verified) return { course: c, role: "visitor", learners: [] };
  throw new EducationError("That course isn't there any more.", 404);
}

/** Whose ticks to show: the one asked for, else the member themself, else the first child. */
function chooseLearner(learners: LearnerRow[], raw: unknown): LearnerRow | null {
  if (!learners.length) return null;
  const key = typeof raw === "string" && raw ? raw : null;
  return (key && learners.find((l) => l.key === key)) || learners.find((l) => l.key === SELF) || learners[0];
}

const LESSON_SELECT = { id: true, moduleId: true, title: true, durationMin: true, materialId: true, sortOrder: true } as const;

/** Every lesson of a course in curriculum order: by module, then the lessons in no module. */
async function orderedLessons(courseId: string) {
  const [modules, lessons] = await Promise.all([
    prisma.courseModule.findMany({ where: { courseId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, summary: true } }),
    prisma.courseLesson.findMany({ where: { courseId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: LESSON_SELECT }),
  ]);
  const order = new Map(modules.map((m, i) => [m.id, i]));
  const sorted = [...lessons].sort((a, b) => {
    const ma = a.moduleId !== null && order.has(a.moduleId) ? order.get(a.moduleId)! : modules.length;
    const mb = b.moduleId !== null && order.has(b.moduleId) ? order.get(b.moduleId)! : modules.length;
    return ma - mb;
  });
  return { modules, lessons: sorted };
}

function progressOf(total: number, done: number): CurriculumProgress {
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export async function getCurriculum(idOrSlug: string, userId: string | null, rawLearner?: unknown): Promise<CourseCurriculum> {
  const v = await viewerOf(idOrSlug, userId);
  const c = v.course;
  const learner = v.role === "learner" ? chooseLearner(v.learners, rawLearner) : null;
  const { modules, lessons } = await orderedLessons(c.id);
  const myEnrolments = v.learners.map((l) => l.enrollmentId);
  const [sessions, materials, done, attended] = await Promise.all([
    prisma.courseSession.findMany({
      where: {
        courseId: c.id,
        // A booked one-to-one class is only for its own enrolment (and the teacher).
        ...(v.role === "teacher" ? {} : { OR: [{ enrollmentId: null }, { enrollmentId: { in: myEnrolments } }] }),
      },
      orderBy: { startsAt: "asc" },
      take: 500,
      select: { id: true, moduleId: true, title: true, startsAt: true, durationMin: true, status: true },
    }),
    prisma.courseMaterial.findMany({
      where: { courseId: c.id, id: { in: lessons.map((l) => l.materialId).filter((x): x is string => !!x) } },
      select: { id: true, kind: true, title: true },
    }),
    learner
      ? prisma.lessonCompletion.findMany({ where: { enrollmentId: learner.enrollmentId, lesson: { courseId: c.id } }, select: { lessonId: true } })
      : Promise.resolve([]),
    learner ? prisma.courseAttendance.findMany({ where: { enrollmentId: learner.enrollmentId }, select: { sessionId: true } }) : Promise.resolve([]),
  ]);
  const matBy = new Map(materials.map((m) => [m.id, m]));
  const doneSet = new Set(done.map((d) => d.lessonId));
  const attendedSet = new Set(attended.map((a) => a.sessionId));
  const moduleIds = new Set(modules.map((m) => m.id));
  const now = Date.now();

  const lessonDto = (l: (typeof lessons)[number]): CurriculumLesson => ({
    id: l.id,
    moduleId: l.moduleId && moduleIds.has(l.moduleId) ? l.moduleId : null,
    title: l.title,
    durationMin: l.durationMin,
    material: l.materialId ? (matBy.get(l.materialId) ?? null) : null,
    done: learner ? doneSet.has(l.id) : null,
  });
  const classDto = (s: (typeof sessions)[number]): CurriculumClass => ({
    id: s.id,
    moduleId: s.moduleId && moduleIds.has(s.moduleId) ? s.moduleId : null,
    title: s.title,
    startsAt: s.startsAt.toISOString(),
    durationMin: s.durationMin,
    status: s.status === "SCHEDULED" && s.startsAt.getTime() + s.durationMin * 60_000 < now ? "COMPLETED" : s.status,
    attended: learner ? attendedSet.has(s.id) : null,
  });
  const allLessons = lessons.map(lessonDto);
  const allClasses = sessions.map(classDto);

  return {
    course: { id: c.id, slug: c.slug, title: c.title, status: c.status, pacing: c.pacing },
    role: v.role,
    canManage: v.role === "teacher" && c.status !== "REMOVED",
    canOpen: v.role !== "visitor",
    learners: v.learners.map((l) => ({ key: l.key, name: l.name, isChild: l.isChild })),
    learnerKey: learner?.key ?? null,
    modules: modules.map((m) => ({
      id: m.id,
      title: m.title,
      summary: m.summary,
      lessons: allLessons.filter((l) => l.moduleId === m.id),
      classes: allClasses.filter((s) => s.moduleId === m.id),
    })),
    loose: { lessons: allLessons.filter((l) => !l.moduleId), classes: allClasses.filter((s) => !s.moduleId) },
    progress: learner ? progressOf(allLessons.length, allLessons.filter((l) => l.done).length) : null,
    limits: CURRICULUM_LIMITS,
  };
}

/** One lesson, for the teacher and enrolled learners. */
export async function getLesson(idOrSlug: string, lessonId: string, userId: string, rawLearner?: unknown): Promise<LessonDetail> {
  const v = await viewerOf(idOrSlug, userId);
  if (v.role === "visitor") throw new EducationError("Lessons are for the course's teacher and enrolled students.", 403);
  const c = v.course;
  const row = await prisma.courseLesson.findFirst({
    where: { id: lessonId, courseId: c.id },
    select: { id: true, title: true, body: true, durationMin: true, materialId: true, module: { select: { id: true, title: true } } },
  });
  if (!row) throw new EducationError("That lesson isn't there any more.", 404);
  const learner = v.role === "learner" ? chooseLearner(v.learners, rawLearner) : null;
  const { lessons } = await orderedLessons(c.id);
  const i = lessons.findIndex((l) => l.id === row.id);
  const [material, done] = await Promise.all([
    row.materialId ? materialDto(c.id, row.materialId) : Promise.resolve(null),
    learner
      ? prisma.lessonCompletion.findMany({ where: { enrollmentId: learner.enrollmentId, lesson: { courseId: c.id } }, select: { lessonId: true } })
      : Promise.resolve([]),
  ]);
  const doneSet = new Set(done.map((d) => d.lessonId));
  const near = (l: (typeof lessons)[number] | undefined) => (l ? { id: l.id, title: l.title } : null);
  return {
    course: { id: c.id, slug: c.slug, title: c.title, status: c.status, pacing: c.pacing },
    lesson: { id: row.id, title: row.title, body: row.body, durationMin: row.durationMin, module: row.module, material },
    canManage: v.role === "teacher" && c.status !== "REMOVED",
    learners: v.learners.map((l) => ({ key: l.key, name: l.name, isChild: l.isChild })),
    learnerKey: learner?.key ?? null,
    done: learner ? doneSet.has(row.id) : null,
    prev: near(lessons[i - 1]),
    next: near(lessons[i + 1]),
    progress: learner ? progressOf(lessons.length, lessons.filter((l) => doneSet.has(l.id)).length) : null,
  };
}

/** Mark a lesson done (or not) for one of the viewer's enrolled learners. */
export async function setLessonDone(
  idOrSlug: string,
  lessonId: string,
  userId: string,
  body: { learner?: unknown; done?: unknown },
): Promise<{ done: boolean; learnerKey: string; progress: CurriculumProgress }> {
  const { course, role, learners } = await courseAccess(idOrSlug, userId);
  if (role !== "learner") throw new EducationError("Only enrolled students mark lessons done.", 403);
  const learner = pickLearner(learners, body.learner);
  const lesson = await prisma.courseLesson.findFirst({ where: { id: lessonId, courseId: course.id }, select: { id: true } });
  if (!lesson) throw new EducationError("That lesson isn't there any more.", 404);
  const done = body.done !== false;
  if (done) {
    await prisma.lessonCompletion.upsert({
      where: { lessonId_enrollmentId: { lessonId: lesson.id, enrollmentId: learner.enrollmentId } },
      create: { lessonId: lesson.id, enrollmentId: learner.enrollmentId },
      update: {},
    });
  } else {
    await prisma.lessonCompletion.deleteMany({ where: { lessonId: lesson.id, enrollmentId: learner.enrollmentId } });
  }
  const [total, doneN] = await Promise.all([
    prisma.courseLesson.count({ where: { courseId: course.id } }),
    prisma.lessonCompletion.count({ where: { enrollmentId: learner.enrollmentId, lesson: { courseId: course.id } } }),
  ]);
  return { done, learnerKey: learner.key, progress: progressOf(total, doneN) };
}

/** How many lessons a course has (the submit rule for self-paced courses). */
export async function lessonCount(courseId: string): Promise<number> {
  return prisma.courseLesson.count({ where: { courseId } });
}

/* ── the teacher ────────────────────────────────────────────── */

function cleanTitle(v: unknown, what: string): string {
  const t = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (t.length < CURRICULUM_LIMITS.titleMin) throw new EducationError(`Give the ${what} a title.`);
  if (t.length > CURRICULUM_LIMITS.titleMax) throw new EducationError(`Keep the title under ${CURRICULUM_LIMITS.titleMax} characters.`);
  return t;
}

function cleanText(v: unknown, max: number, what: string): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new EducationError(`The ${what} must be text.`);
  const t = v.replace(/\r\n/g, "\n").trim();
  if (t.length > max) throw new EducationError(`Keep the ${what} under ${max} characters.`);
  return t || null;
}

function cleanMinutes(v: unknown): number | null {
  if (v === undefined || v === null || v === "" || v === 0) return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < 1 || n > CURRICULUM_LIMITS.minutesMax) {
    throw new EducationError(`A lesson takes between 1 and ${CURRICULUM_LIMITS.minutesMax} minutes (or leave it empty).`);
  }
  return n;
}

async function cleanModule(v: unknown, courseId: string): Promise<string | null> {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw new EducationError("Pick a module from this course.");
  const m = await prisma.courseModule.findFirst({ where: { id: v, courseId }, select: { id: true } });
  if (!m) throw new EducationError("Pick a module from this course.");
  return m.id;
}

async function cleanMaterial(v: unknown, courseId: string): Promise<string | null> {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw new EducationError("Pick material from this course.");
  const m = await prisma.courseMaterial.findFirst({ where: { id: v, courseId }, select: { id: true } });
  if (!m) throw new EducationError("Pick material from this course.");
  return m.id;
}

async function noBannedWords(...parts: (string | null)[]): Promise<void> {
  if (await containsBannedWord(parts.filter(Boolean).join("\n"))) {
    throw new EducationError("That contains a word that isn't allowed on World We Care. Please reword it.");
  }
}

async function nextOrder(where: { courseId: string; moduleId?: string | null }, kind: "module" | "lesson"): Promise<number> {
  const agg =
    kind === "module"
      ? await prisma.courseModule.aggregate({ where: { courseId: where.courseId }, _max: { sortOrder: true } })
      : await prisma.courseLesson.aggregate({ where: { courseId: where.courseId, moduleId: where.moduleId ?? null }, _max: { sortOrder: true } });
  return (agg._max.sortOrder ?? -1) + 1;
}

async function ownCourse(idOrSlug: string, teacherId: string) {
  return teacherCourse(idOrSlug, teacherId);
}

export async function createModule(idOrSlug: string, teacherId: string, body: Record<string, unknown>): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const title = cleanTitle(body.title, "module");
  const summary = cleanText(body.summary, CURRICULUM_LIMITS.summaryMax, "summary");
  await noBannedWords(title, summary);
  if ((await prisma.courseModule.count({ where: { courseId: c.id } })) >= CURRICULUM_LIMITS.modulesMax) {
    throw new EducationError(`A course can have up to ${CURRICULUM_LIMITS.modulesMax} modules.`);
  }
  await prisma.courseModule.create({ data: { courseId: c.id, title, summary, sortOrder: await nextOrder({ courseId: c.id }, "module") } });
  return getCurriculum(c.id, teacherId);
}

export async function updateModule(idOrSlug: string, moduleId: string, teacherId: string, body: Record<string, unknown>): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const m = await prisma.courseModule.findFirst({ where: { id: moduleId, courseId: c.id } });
  if (!m) throw new EducationError("That module isn't there any more.", 404);
  const title = body.title === undefined ? m.title : cleanTitle(body.title, "module");
  const summary = body.summary === undefined ? m.summary : cleanText(body.summary, CURRICULUM_LIMITS.summaryMax, "summary");
  await noBannedWords(title, summary);
  await prisma.courseModule.update({ where: { id: m.id }, data: { title, summary } });
  return getCurriculum(c.id, teacherId);
}

/** Its lessons and classes stay, in no module (lessons after the ones already there). */
export async function deleteModule(idOrSlug: string, moduleId: string, teacherId: string): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const m = await prisma.courseModule.findFirst({ where: { id: moduleId, courseId: c.id }, select: { id: true } });
  if (!m) throw new EducationError("That module isn't there any more.", 404);
  const start = await nextOrder({ courseId: c.id, moduleId: null }, "lesson");
  const moving = await prisma.courseLesson.findMany({ where: { moduleId: m.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  await prisma.$transaction([
    ...moving.map((l, i) => prisma.courseLesson.update({ where: { id: l.id }, data: { moduleId: null, sortOrder: start + i } })),
    prisma.courseSession.updateMany({ where: { moduleId: m.id }, data: { moduleId: null } }),
    prisma.courseModule.delete({ where: { id: m.id } }),
  ]);
  return getCurriculum(c.id, teacherId);
}

/**
 * Reorder: `{ modules: [ids…] }` (every module of the course, in the new
 * order) or `{ moduleId: id | null, lessons: [ids…] }` (every lesson in
 * that module, or in no module, in the new order).
 */
export async function reorderCurriculum(idOrSlug: string, teacherId: string, body: Record<string, unknown>): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const ids = (v: unknown) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : null);
  const sameSet = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));
  if (body.modules !== undefined) {
    const order = ids(body.modules);
    const have = (await prisma.courseModule.findMany({ where: { courseId: c.id }, select: { id: true } })).map((m) => m.id);
    if (!order || !sameSet(order, have)) throw new EducationError("The modules changed meanwhile. Reload and try again.", 409);
    await prisma.$transaction(order.map((id, i) => prisma.courseModule.update({ where: { id }, data: { sortOrder: i } })));
  } else if (body.lessons !== undefined) {
    const order = ids(body.lessons);
    const moduleId = await cleanModule(body.moduleId, c.id);
    const have = (await prisma.courseLesson.findMany({ where: { courseId: c.id, moduleId }, select: { id: true } })).map((l) => l.id);
    if (!order || !sameSet(order, have)) throw new EducationError("The lessons changed meanwhile. Reload and try again.", 409);
    await prisma.$transaction(order.map((id, i) => prisma.courseLesson.update({ where: { id }, data: { sortOrder: i } })));
  } else {
    throw new EducationError("Send the new order.");
  }
  return getCurriculum(c.id, teacherId);
}

export async function createLesson(idOrSlug: string, teacherId: string, body: Record<string, unknown>): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const title = cleanTitle(body.title, "lesson");
  const text = cleanText(body.body, CURRICULUM_LIMITS.bodyMax, "lesson text");
  const durationMin = cleanMinutes(body.durationMin);
  const moduleId = await cleanModule(body.moduleId, c.id);
  const materialId = await cleanMaterial(body.materialId, c.id);
  await noBannedWords(title, text);
  if ((await prisma.courseLesson.count({ where: { courseId: c.id } })) >= CURRICULUM_LIMITS.lessonsMax) {
    throw new EducationError(`A course can have up to ${CURRICULUM_LIMITS.lessonsMax} lessons.`);
  }
  await prisma.courseLesson.create({
    data: { courseId: c.id, moduleId, title, body: text, durationMin, materialId, sortOrder: await nextOrder({ courseId: c.id, moduleId }, "lesson") },
  });
  return getCurriculum(c.id, teacherId);
}

/** Title, text, minutes, material; a new module puts it at the end of that module. */
export async function updateLesson(idOrSlug: string, lessonId: string, teacherId: string, body: Record<string, unknown>): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const l = await prisma.courseLesson.findFirst({ where: { id: lessonId, courseId: c.id } });
  if (!l) throw new EducationError("That lesson isn't there any more.", 404);
  const title = body.title === undefined ? l.title : cleanTitle(body.title, "lesson");
  const text = body.body === undefined ? l.body : cleanText(body.body, CURRICULUM_LIMITS.bodyMax, "lesson text");
  const durationMin = body.durationMin === undefined ? l.durationMin : cleanMinutes(body.durationMin);
  const materialId = body.materialId === undefined ? l.materialId : await cleanMaterial(body.materialId, c.id);
  const moduleId = body.moduleId === undefined ? l.moduleId : await cleanModule(body.moduleId, c.id);
  await noBannedWords(title, text);
  const sortOrder = moduleId !== l.moduleId ? await nextOrder({ courseId: c.id, moduleId }, "lesson") : l.sortOrder;
  await prisma.courseLesson.update({ where: { id: l.id }, data: { title, body: text, durationMin, materialId, moduleId, sortOrder } });
  return getCurriculum(c.id, teacherId);
}

/** Learners' ticks for it go too. */
export async function deleteLesson(idOrSlug: string, lessonId: string, teacherId: string): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const l = await prisma.courseLesson.findFirst({ where: { id: lessonId, courseId: c.id }, select: { id: true } });
  if (!l) throw new EducationError("That lesson isn't there any more.", 404);
  await prisma.courseLesson.delete({ where: { id: l.id } });
  return getCurriculum(c.id, teacherId);
}

/** Put a class into a module (or take it out with null). */
export async function setClassModule(idOrSlug: string, sessionId: string, teacherId: string, rawModule: unknown): Promise<CourseCurriculum> {
  const c = await ownCourse(idOrSlug, teacherId);
  const s = await prisma.courseSession.findFirst({ where: { id: sessionId, courseId: c.id }, select: { id: true } });
  if (!s) throw new EducationError("That class isn't there any more.", 404);
  const moduleId = await cleanModule(rawModule, c.id);
  await prisma.courseSession.update({ where: { id: s.id }, data: { moduleId } });
  return getCurriculum(c.id, teacherId);
}
