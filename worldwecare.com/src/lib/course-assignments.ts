/**
 * Education, part 8: assignments and quizzes (docs/features/education.md).
 *
 * The teacher sets work for a course, optionally tied to one class:
 *   • an ASSIGNMENT: instructions, an optional due date, optional points,
 *     and whether learners may attach a file. Learners answer in text
 *     and/or a file (the same types and 20 MB limit as learning
 *     material, stored encrypted). The teacher gives points and feedback.
 *   • a QUIZ: 1–50 multiple-choice questions (2–6 options, one right
 *     answer). Learners answer once; it is scored at once, and they then
 *     see which answers were right. The right answers never reach a
 *     learner before they've answered.
 *
 * A parent does the work for an enrolled child (one submission per
 * learner). Work can be changed until the teacher has reviewed it; after
 * the due date it is still accepted but marked late.
 *
 * Learners are told about new work; the teacher about submissions; the
 * learner's account about feedback.
 */

import { createHash } from "crypto";
import type { CourseAssignmentKind, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { createManyUserNotifications, createUserNotification } from "./notifications";
import { EducationError } from "./teachers";
import { MATERIAL_LIMITS, opensInline, sniffMaterialMime } from "./course-materials";
import { deletePrivateFile, privateFileLink, privateStorageReady, writePrivateFile } from "./private-files";
import { courseAccess, pickLearner, teacherCourse, type LearnerRow } from "./course-access";

export const ASSIGNMENT_LIMITS = {
  perCourse: 100,
  titleMax: 160,
  instructionsMin: 5,
  instructionsMax: 10000,
  answerMax: 20000,
  feedbackMax: 5000,
  pointsMax: 1000,
  questionsMax: 50,
  optionsMin: 2,
  optionsMax: 6,
  questionMax: 500,
  optionMax: 200,
  fileMaxMb: MATERIAL_LIMITS.fileMaxMb,
} as const;

type QuizQuestion = { question: string; options: string[]; answer: number };

export interface SubmissionDto {
  id: string;
  learnerKey: string;
  learnerName: string;
  text: string | null;
  /** QUIZ: the chosen option per question. */
  answers: number[] | null;
  file: { name: string; mime: string; bytes: number; opensInline: boolean } | null;
  status: "SUBMITTED" | "REVIEWED";
  score: number | null;
  feedback: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  late: boolean;
}

export interface AssignmentDto {
  id: string;
  kind: CourseAssignmentKind;
  title: string;
  instructions: string;
  dueAt: string | null;
  /** ASSIGNMENT: points available (null = feedback only). QUIZ: the number of questions. */
  maxPoints: number | null;
  allowFile: boolean;
  session: { id: string; title: string; startsAt: string } | null;
  /**
   * QUIZ questions. `answer` (the right option) is only included for the
   * teacher, and for a learner once that learner has answered.
   */
  questions: Array<{ question: string; options: string[]; answer?: number }> | null;
  createdAt: string;
  /** Teacher only: how many learners have handed it in, and how many are reviewed. */
  counts: { learners: number; submitted: number; reviewed: number } | null;
  /** Learner view: one entry per learner on the viewer's account, with their work or null. */
  mine: Array<{ learnerKey: string; learnerName: string; submission: SubmissionDto | null }> | null;
}

export interface AssignmentsResult {
  role: "teacher" | "learner";
  course: { id: string; slug: string; title: string };
  limits: typeof ASSIGNMENT_LIMITS;
  items: AssignmentDto[];
}

function quizOf(raw: Prisma.JsonValue | null): QuizQuestion[] {
  return Array.isArray(raw) ? (raw as unknown as QuizQuestion[]) : [];
}

const A_SELECT = {
  id: true,
  kind: true,
  title: true,
  instructions: true,
  dueAt: true,
  maxPoints: true,
  allowFile: true,
  questions: true,
  createdAt: true,
  session: { select: { id: true, title: true, startsAt: true } },
} as const;

type ARow = Prisma.CourseAssignmentGetPayload<{ select: typeof A_SELECT }>;

const S_SELECT = {
  id: true,
  enrollmentId: true,
  text: true,
  answers: true,
  originalName: true,
  mime: true,
  bytes: true,
  status: true,
  score: true,
  feedback: true,
  submittedAt: true,
  reviewedAt: true,
  enrollment: { select: { learnerKey: true, studentNameSnapshot: true, studentProfile: { select: { name: true, birthYear: true } }, student: { select: { id: true, displayName: true } } } },
} as const;

type SRow = Prisma.AssignmentSubmissionGetPayload<{ select: typeof S_SELECT }>;

function subDto(s: SRow, dueAt: Date | null): SubmissionDto {
  return {
    id: s.id,
    learnerKey: s.enrollment.learnerKey,
    learnerName: s.enrollment.studentProfile?.name ?? s.enrollment.student?.displayName ?? s.enrollment.studentNameSnapshot,
    text: s.text,
    answers: Array.isArray(s.answers) ? (s.answers as number[]) : null,
    file: s.originalName && s.mime ? { name: s.originalName, mime: s.mime, bytes: s.bytes ?? 0, opensInline: opensInline(s.mime) } : null,
    status: s.status,
    score: s.score,
    feedback: s.feedback,
    submittedAt: s.submittedAt.toISOString(),
    reviewedAt: s.reviewedAt?.toISOString() ?? null,
    late: !!dueAt && s.submittedAt > dueAt,
  };
}

function aDto(a: ARow, showAnswers: boolean): Omit<AssignmentDto, "counts" | "mine"> {
  const qs = a.kind === "QUIZ" ? quizOf(a.questions) : null;
  return {
    id: a.id,
    kind: a.kind,
    title: a.title,
    instructions: a.instructions,
    dueAt: a.dueAt?.toISOString() ?? null,
    maxPoints: a.kind === "QUIZ" ? (qs?.length ?? 0) : a.maxPoints,
    allowFile: a.kind === "ASSIGNMENT" && a.allowFile,
    session: a.session ? { id: a.session.id, title: a.session.title, startsAt: a.session.startsAt.toISOString() } : null,
    questions: qs ? qs.map((q) => (showAnswers ? { question: q.question, options: q.options, answer: q.answer } : { question: q.question, options: q.options })) : null,
    createdAt: a.createdAt.toISOString(),
  };
}

/* ── reading ───────────────────────────────────────────────────── */

export async function listAssignments(idOrSlug: string, userId: string): Promise<AssignmentsResult> {
  const { course, role, learners } = await courseAccess(idOrSlug, userId);
  const rows = await prisma.courseAssignment.findMany({
    where: { courseId: course.id },
    orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    take: ASSIGNMENT_LIMITS.perCourse,
    select: A_SELECT,
  });
  const ids = rows.map((r) => r.id);
  let items: AssignmentDto[];
  if (role === "teacher") {
    const [enrolled, subs] = await Promise.all([
      prisma.courseEnrollment.count({ where: { courseId: course.id, status: "ACTIVE" } }),
      prisma.assignmentSubmission.groupBy({
        by: ["assignmentId", "status"],
        where: { assignmentId: { in: ids }, enrollment: { status: "ACTIVE" } },
        _count: { _all: true },
      }),
    ]);
    items = rows.map((r) => {
      const mineCounts = subs.filter((s) => s.assignmentId === r.id);
      const submitted = mineCounts.reduce((n, s) => n + s._count._all, 0);
      const reviewed = mineCounts.filter((s) => s.status === "REVIEWED").reduce((n, s) => n + s._count._all, 0);
      return { ...aDto(r, true), counts: { learners: enrolled, submitted, reviewed }, mine: null };
    });
  } else {
    const subs = await prisma.assignmentSubmission.findMany({
      where: { assignmentId: { in: ids }, enrollmentId: { in: learners.map((l) => l.enrollmentId) } },
      select: { ...S_SELECT, assignmentId: true },
    });
    items = rows.map((r) => {
      const mine = learners.map((l) => {
        const s = subs.find((x) => x.assignmentId === r.id && x.enrollmentId === l.enrollmentId);
        return { learnerKey: l.key, learnerName: l.name, submission: s ? subDto(s, r.dueAt) : null };
      });
      // The right answers appear once every learner on this account has answered the quiz.
      const answered = r.kind === "QUIZ" && mine.every((m) => !!m.submission);
      return { ...aDto(r, answered), counts: null, mine };
    });
  }
  return { role, course: { id: course.id, slug: course.slug, title: course.title }, limits: ASSIGNMENT_LIMITS, items };
}

/* ── the teacher ───────────────────────────────────────────────── */

export interface AssignmentInput {
  kind?: unknown;
  title?: unknown;
  instructions?: unknown;
  dueAt?: unknown;
  maxPoints?: unknown;
  allowFile?: unknown;
  sessionId?: unknown;
  questions?: unknown;
}

function cleanStr(v: unknown, field: string, min: number, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min) throw new EducationError(min <= 1 ? `${field} is required.` : `${field} needs at least ${min} characters.`);
  if (s.length > max) throw new EducationError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s;
}

function cleanDue(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = typeof v === "string" || typeof v === "number" ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) throw new EducationError("Pick a due date and time.");
  if (d.getTime() > Date.now() + 2 * 365 * 24 * 3600_000) throw new EducationError("The due date can be up to two years ahead.");
  return d;
}

function cleanPoints(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < 1 || n > ASSIGNMENT_LIMITS.pointsMax) throw new EducationError(`Points go from 1 to ${ASSIGNMENT_LIMITS.pointsMax}, or leave it empty for feedback only.`);
  return n;
}

function cleanQuestions(v: unknown): QuizQuestion[] {
  if (!Array.isArray(v) || v.length === 0) throw new EducationError("Add at least one question.");
  if (v.length > ASSIGNMENT_LIMITS.questionsMax) throw new EducationError(`A quiz can have up to ${ASSIGNMENT_LIMITS.questionsMax} questions.`);
  return v.map((raw, i) => {
    const q = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const n = i + 1;
    const question = cleanStr(q.question, `Question ${n}`, 1, ASSIGNMENT_LIMITS.questionMax);
    if (!Array.isArray(q.options)) throw new EducationError(`Question ${n} needs options.`);
    const options = q.options.map((o, j) => cleanStr(o, `Question ${n}, option ${j + 1}`, 1, ASSIGNMENT_LIMITS.optionMax));
    if (options.length < ASSIGNMENT_LIMITS.optionsMin || options.length > ASSIGNMENT_LIMITS.optionsMax) {
      throw new EducationError(`Question ${n} needs ${ASSIGNMENT_LIMITS.optionsMin} to ${ASSIGNMENT_LIMITS.optionsMax} options.`);
    }
    const answer = typeof q.answer === "number" ? q.answer : Number(q.answer);
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) throw new EducationError(`Mark the right answer for question ${n}.`);
    return { question, options, answer };
  });
}

async function cleanSessionId(v: unknown, courseId: string): Promise<string | null> {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string") throw new EducationError("Pick one of this course's classes.");
  const s = await prisma.courseSession.findFirst({ where: { id: v, courseId }, select: { id: true } });
  if (!s) throw new EducationError("Pick one of this course's classes.");
  return s.id;
}

async function noBanned(...parts: (string | null | undefined)[]): Promise<void> {
  for (const p of parts) if (p && (await containsBannedWord(p))) throw new EducationError("Please reword: something in it isn't allowed on World We Care.");
}

async function learnerAccounts(courseId: string): Promise<string[]> {
  const rows = await prisma.courseEnrollment.findMany({ where: { courseId, status: "ACTIVE" }, select: { studentId: true } });
  return [...new Set(rows.map((r) => r.studentId))];
}

export async function createAssignment(idOrSlug: string, teacherId: string, input: AssignmentInput) {
  const c = await teacherCourse(idOrSlug, teacherId);
  if ((await prisma.courseAssignment.count({ where: { courseId: c.id } })) >= ASSIGNMENT_LIMITS.perCourse) {
    throw new EducationError(`A course can have up to ${ASSIGNMENT_LIMITS.perCourse} assignments and quizzes.`);
  }
  const kind: CourseAssignmentKind = input.kind === "QUIZ" ? "QUIZ" : "ASSIGNMENT";
  const title = cleanStr(input.title, "Title", 2, ASSIGNMENT_LIMITS.titleMax);
  // A quiz's questions speak for themselves; written work needs to say what to do.
  const instructions =
    kind === "QUIZ" && (input.instructions === undefined || input.instructions === null || (typeof input.instructions === "string" && !input.instructions.trim()))
      ? ""
      : cleanStr(input.instructions, "Instructions", ASSIGNMENT_LIMITS.instructionsMin, ASSIGNMENT_LIMITS.instructionsMax);
  const questions = kind === "QUIZ" ? cleanQuestions(input.questions) : null;
  const dueAt = cleanDue(input.dueAt);
  if (dueAt && dueAt.getTime() < Date.now() - 60_000) throw new EducationError("The due date has to be in the future.");
  await noBanned(title, instructions, ...(questions ?? []).flatMap((q) => [q.question, ...q.options]));
  const row = await prisma.courseAssignment.create({
    data: {
      courseId: c.id,
      sessionId: await cleanSessionId(input.sessionId, c.id),
      kind,
      title,
      instructions,
      dueAt,
      maxPoints: kind === "ASSIGNMENT" ? cleanPoints(input.maxPoints) : null,
      allowFile: kind === "ASSIGNMENT" ? input.allowFile !== false : false,
      questions: questions ?? undefined,
    },
    select: { id: true },
  });
  if (c.status === "PUBLISHED" || c.status === "ARCHIVED") {
    await createManyUserNotifications(await learnerAccounts(c.id), {
      type: "COURSE_UPDATE",
      title: `New ${kind === "QUIZ" ? "quiz" : "assignment"} in "${c.title.slice(0, 60)}"`,
      body: dueAt ? `${title} · due ${dueAt.toUTCString().slice(0, 22)} UTC` : title,
      actionUrl: `/education/courses/${c.slug}/assignments`,
    });
  }
  return oneAssignment(c.id, teacherId, row.id);
}

/** One assignment as the viewer sees it. */
async function oneAssignment(courseId: string, userId: string, assignmentId: string): Promise<AssignmentDto> {
  const item = (await listAssignments(courseId, userId)).items.find((x) => x.id === assignmentId);
  if (!item) throw new EducationError("That assignment isn't there any more.", 404);
  return item;
}

export async function updateAssignment(idOrSlug: string, assignmentId: string, teacherId: string, input: AssignmentInput) {
  const c = await teacherCourse(idOrSlug, teacherId);
  const a = await prisma.courseAssignment.findFirst({ where: { id: assignmentId, courseId: c.id } });
  if (!a) throw new EducationError("That assignment isn't there any more.", 404);
  const data: Prisma.CourseAssignmentUpdateInput = {};
  if (input.title !== undefined) data.title = cleanStr(input.title, "Title", 2, ASSIGNMENT_LIMITS.titleMax);
  if (input.instructions !== undefined) {
    data.instructions =
      a.kind === "QUIZ" && (input.instructions === null || (typeof input.instructions === "string" && !input.instructions.trim()))
        ? ""
        : cleanStr(input.instructions, "Instructions", ASSIGNMENT_LIMITS.instructionsMin, ASSIGNMENT_LIMITS.instructionsMax);
  }
  if (input.dueAt !== undefined) data.dueAt = cleanDue(input.dueAt);
  if (input.sessionId !== undefined) {
    const sid = await cleanSessionId(input.sessionId, c.id);
    data.session = sid ? { connect: { id: sid } } : { disconnect: true };
  }
  if (a.kind === "ASSIGNMENT") {
    if (input.maxPoints !== undefined) data.maxPoints = cleanPoints(input.maxPoints);
    if (input.allowFile !== undefined) data.allowFile = input.allowFile !== false;
  } else if (input.questions !== undefined) {
    // A quiz someone has answered keeps its questions: changing them would change marks already given.
    if (await prisma.assignmentSubmission.count({ where: { assignmentId: a.id } })) {
      throw new EducationError("Students have already answered this quiz, so its questions can't change. Set a new quiz instead.");
    }
    data.questions = cleanQuestions(input.questions);
  }
  await noBanned(data.title as string | undefined, data.instructions as string | undefined);
  await prisma.courseAssignment.update({ where: { id: a.id }, data });
  return oneAssignment(c.id, teacherId, a.id);
}

export async function deleteAssignment(idOrSlug: string, assignmentId: string, teacherId: string) {
  const c = await teacherCourse(idOrSlug, teacherId);
  const a = await prisma.courseAssignment.findFirst({ where: { id: assignmentId, courseId: c.id }, select: { id: true } });
  if (!a) return;
  const files = await prisma.assignmentSubmission.findMany({ where: { assignmentId: a.id, storageKey: { not: null } }, select: { storageKey: true } });
  await prisma.courseAssignment.delete({ where: { id: a.id } });
  for (const f of files) if (f.storageKey) await deletePrivateFile(f.storageKey).catch(() => undefined);
}

/** Every enrolled learner and their work, for the teacher. */
export async function listSubmissions(idOrSlug: string, assignmentId: string, teacherId: string) {
  const c = await teacherCourse(idOrSlug, teacherId);
  const a = await prisma.courseAssignment.findFirst({ where: { id: assignmentId, courseId: c.id }, select: A_SELECT });
  if (!a) throw new EducationError("That assignment isn't there any more.", 404);
  const [enrolments, subs] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { courseId: c.id, status: "ACTIVE" },
      orderBy: { enrolledAt: "asc" },
      select: { id: true, learnerKey: true, studentNameSnapshot: true, studentProfile: { select: { name: true, birthYear: true } }, student: { select: { id: true, displayName: true } } },
    }),
    prisma.assignmentSubmission.findMany({ where: { assignmentId: a.id }, select: S_SELECT }),
  ]);
  const byEnrolment = new Map(subs.map((s) => [s.enrollmentId, s]));
  const year = new Date().getUTCFullYear();
  return {
    assignment: { ...aDto(a, true), counts: null, mine: null } as AssignmentDto,
    learners: enrolments.map((e) => {
      const s = byEnrolment.get(e.id);
      return {
        enrollmentId: e.id,
        name: e.studentProfile?.name ?? e.student?.displayName ?? e.studentNameSnapshot,
        childAge: e.studentProfile ? year - e.studentProfile.birthYear : null,
        parent: e.studentProfile ? { id: e.student.id, name: e.student.displayName } : null,
        submission: s ? subDto(s, a.dueAt) : null,
      };
    }),
  };
}

export async function reviewSubmission(idOrSlug: string, submissionId: string, teacherId: string, input: { score?: unknown; feedback?: unknown }) {
  const c = await teacherCourse(idOrSlug, teacherId);
  const s = await prisma.assignmentSubmission.findFirst({
    where: { id: submissionId, assignment: { courseId: c.id } },
    select: { id: true, assignment: { select: { id: true, kind: true, title: true, maxPoints: true } }, enrollment: { select: { studentId: true, studentProfile: { select: { name: true } } } } },
  });
  if (!s) throw new EducationError("That work isn't there any more.", 404);
  const feedback = input.feedback === undefined || input.feedback === null || input.feedback === "" ? null : cleanStr(input.feedback, "Feedback", 1, ASSIGNMENT_LIMITS.feedbackMax);
  let score: number | null | undefined;
  if (s.assignment.kind === "ASSIGNMENT" && input.score !== undefined) {
    if (input.score === null || input.score === "") score = null;
    else {
      const n = typeof input.score === "number" ? input.score : Number(input.score);
      const max = s.assignment.maxPoints;
      if (!max) throw new EducationError("This assignment has no points. Give feedback instead.");
      if (!Number.isInteger(n) || n < 0 || n > max) throw new EducationError(`Give from 0 to ${max} points.`);
      score = n;
    }
  }
  if (feedback === null && (score === undefined || score === null) && s.assignment.kind === "ASSIGNMENT") {
    throw new EducationError("Give points or write feedback.");
  }
  await noBanned(feedback);
  await prisma.assignmentSubmission.update({
    where: { id: s.id },
    data: { feedback, ...(score !== undefined ? { score } : {}), status: "REVIEWED", reviewedAt: new Date() },
  });
  const who = s.enrollment.studentProfile?.name;
  await createUserNotification({
    userId: s.enrollment.studentId,
    type: "COURSE_UPDATE",
    title: who ? `${who}'s work on "${s.assignment.title.slice(0, 60)}" has feedback` : `Your work on "${s.assignment.title.slice(0, 60)}" has feedback`,
    body: feedback ? feedback.slice(0, 140) : null,
    actionUrl: `/education/courses/${c.slug}/assignments`,
  });
  return listSubmissions(c.id, s.assignment.id, teacherId);
}

/* ── the learner ───────────────────────────────────────────────── */

export async function submitAssignment(
  idOrSlug: string,
  assignmentId: string,
  user: { id: string; displayName: string },
  input: { learner?: unknown; text?: unknown; answers?: unknown; file?: { buffer: Buffer; originalName: string } | null; removeFile?: unknown },
) {
  const { course, role, learners } = await courseAccess(idOrSlug, user.id);
  if (role !== "learner") throw new EducationError("Only enrolled students hand in work.", 403);
  const learner: LearnerRow = pickLearner(learners, input.learner);
  const a = await prisma.courseAssignment.findFirst({ where: { id: assignmentId, courseId: course.id } });
  if (!a) throw new EducationError("That assignment isn't there any more.", 404);
  const where = { assignmentId_enrollmentId: { assignmentId: a.id, enrollmentId: learner.enrollmentId } };
  const existing = await prisma.assignmentSubmission.findUnique({ where });
  if (existing?.status === "REVIEWED") throw new EducationError("The teacher has already reviewed this work, so it can't change.");

  if (a.kind === "QUIZ") {
    if (existing) throw new EducationError("This quiz has already been answered.");
    const qs = quizOf(a.questions);
    const answers = Array.isArray(input.answers) ? input.answers.map((x) => (typeof x === "number" ? x : Number(x))) : [];
    if (answers.length !== qs.length || answers.some((x, i) => !Number.isInteger(x) || x < 0 || x >= qs[i].options.length)) {
      throw new EducationError("Answer every question.");
    }
    const score = answers.reduce((n, x, i) => n + (x === qs[i].answer ? 1 : 0), 0);
    await prisma.assignmentSubmission.create({
      data: { assignmentId: a.id, enrollmentId: learner.enrollmentId, answers, score, status: "REVIEWED", reviewedAt: new Date() },
    });
    await createUserNotification({
      userId: course.teacherId,
      type: "COURSE_UPDATE",
      title: `${learner.isChild ? `${learner.name} (${user.displayName}'s child)` : user.displayName} scored ${score}/${qs.length} on "${a.title.slice(0, 60)}"`,
      actionUrl: `/education/teach/${course.id}`,
    });
    return oneAssignment(course.id, user.id, a.id);
  }

  const text = input.text === undefined || input.text === null || input.text === "" ? null : cleanStr(input.text, "Your answer", 1, ASSIGNMENT_LIMITS.answerMax);
  await noBanned(text);
  let file: { storageKey: string; originalName: string; mime: string; bytes: number; sha: string } | null = null;
  if (input.file) {
    if (!a.allowFile) throw new EducationError("This assignment doesn't take files. Write your answer instead.");
    if (!privateStorageReady()) throw new EducationError("Files can't be stored yet. Please try again later.");
    const buf = input.file.buffer;
    if (buf.length === 0) throw new EducationError("That file is empty.");
    if (buf.length > ASSIGNMENT_LIMITS.fileMaxMb * 1024 * 1024) throw new EducationError(`Files can be at most ${ASSIGNMENT_LIMITS.fileMaxMb} MB.`);
    const mime = sniffMaterialMime(buf);
    if (!mime) throw new EducationError("Send a PDF, a photo (JPEG, PNG or WebP), or a Word, PowerPoint or Excel file.");
    const originalName = (input.file.originalName || "work").replace(/[\r\n"\\/]/g, "_").slice(0, 200);
    file = { storageKey: await writePrivateFile("course-submission", buf), originalName, mime, bytes: buf.length, sha: createHash("sha256").update(buf).digest("hex") };
  }
  const keepFile = !file && existing?.storageKey && input.removeFile !== true;
  if (!text && !file && !keepFile) throw new EducationError(a.allowFile ? "Write an answer or attach a file." : "Write an answer.");

  const fileData = file
    ? { originalName: file.originalName, mime: file.mime, bytes: file.bytes, storageKey: file.storageKey }
    : keepFile
      ? {}
      : { originalName: null, mime: null, bytes: null, storageKey: null };
  try {
    await prisma.assignmentSubmission.upsert({
      where,
      create: { assignmentId: a.id, enrollmentId: learner.enrollmentId, text, ...fileData },
      update: { text, ...fileData, submittedAt: new Date() },
    });
  } catch (err) {
    if (file) await deletePrivateFile(file.storageKey).catch(() => undefined);
    throw err;
  }
  // The file it replaced (or that was removed) goes.
  if (existing?.storageKey && (file || !keepFile)) await deletePrivateFile(existing.storageKey).catch(() => undefined);
  if (!existing) {
    await createUserNotification({
      userId: course.teacherId,
      type: "COURSE_UPDATE",
      title: `${learner.isChild ? `${learner.name} (${user.displayName}'s child)` : user.displayName} handed in "${a.title.slice(0, 60)}"`,
      actionUrl: `/education/teach/${course.id}`,
    });
  }
  return oneAssignment(course.id, user.id, a.id);
}

/** A five-minute link to a submitted file: for the teacher, or the account that handed it in. */
export async function submissionFileLink(idOrSlug: string, submissionId: string, userId: string) {
  const { course, role, learners } = await courseAccess(idOrSlug, userId);
  const s = await prisma.assignmentSubmission.findFirst({
    where: { id: submissionId, assignment: { courseId: course.id } },
    select: { id: true, storageKey: true, enrollmentId: true },
  });
  if (!s || !s.storageKey) throw new EducationError("That file isn't there any more.", 404);
  if (role === "learner" && !learners.some((l) => l.enrollmentId === s.enrollmentId)) throw new EducationError("That isn't your work.", 403);
  return privateFileLink(s.id, `u:${userId}`);
}

/** Files of submissions to delete with a course or an account. */
export async function deleteSubmissionFilesFor(
  where: { courseId: string } | { teacherId: string } | { studentId: string } | { studentProfileId: string },
): Promise<void> {
  const rows = await prisma.assignmentSubmission.findMany({
    where: {
      storageKey: { not: null },
      ...("courseId" in where
        ? { assignment: { courseId: where.courseId } }
        : "teacherId" in where
          ? { assignment: { course: { teacherId: where.teacherId } } }
          : "studentProfileId" in where
            ? { enrollment: { studentProfileId: where.studentProfileId } }
            : { enrollment: { studentId: where.studentId } }),
    },
    select: { storageKey: true },
  });
  for (const r of rows) if (r.storageKey) await deletePrivateFile(r.storageKey).catch(() => undefined);
}
