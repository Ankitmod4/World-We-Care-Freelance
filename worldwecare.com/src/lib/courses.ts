/**
 * Education, part 1: courses, class sessions and enrolment
 * (docs/features/education.md).
 *
 * A verified teacher writes a course (DRAFT), adds its class sessions,
 * and sends it for review (PENDING). An Education Admin publishes it or
 * sends it back with a note (question 5.8: every new course is
 * reviewed; once published, the teacher can keep editing it). Members
 * enrol in published courses. Courses for children and teenagers need a
 * teacher verified to work with children.
 *
 * Times are stored in UTC. Each course keeps the teacher's time zone,
 * and the apps show every time in the viewer's own zone.
 */

import type { CourseAudience, CourseLevel, CoursePacing, CourseSessionStatus, CourseStatus, Prisma } from "@prisma/client";
import { randomBytes } from "crypto";
import { prisma } from "./db";
import { containsBannedWord, getMasker } from "./banned-words";
import { createForAdminsAllowed } from "./admin-notifications";
import { createManyUserNotifications, createUserNotification } from "./notifications";
import { slugify } from "./geography-admin";
import { validCourseCategoryId } from "./course-categories";
import { EducationError, VERIFIED_TEACHER, cleanTimezone, requireTeacher, teacherStatus } from "./teachers";
import { SELF, childAudienceBlock, removedMarkerKey, selfAudienceBlock } from "./families";
import { getPaymentSettings } from "./payments";
import { deleteMaterialFilesFor, materialCount, materialsForExport, materialsForLearning } from "./course-materials";
import { ratingOf, recount as recountRatings } from "./course-reviews";
import { deleteSubmissionFilesFor } from "./course-assignments";
import { progressFor, type LearnerProgress } from "./learning-progress";
import { bookingFields, closeBookingForSession, myEnrollmentIds, visibleSessions } from "./course-booking";

/** What a course page needs to know about payments. Never the keys. */
async function coursePayments(): Promise<{ enabled: boolean; currency: string; minCents: number; maxCents: number }> {
  const p = await getPaymentSettings();
  return { enabled: p.enabled, currency: p.currency, minCents: p.minDonationCents, maxCents: p.maxDonationCents };
}

export { EducationError };

export const COURSE_LEVELS: CourseLevel[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "ALL_LEVELS"];
export const COURSE_AUDIENCES: CourseAudience[] = ["ADULTS", "TEENS", "CHILDREN", "ALL_AGES"];
/** Audiences that need a teacher verified to work with children. */
const YOUNG: CourseAudience[] = ["TEENS", "CHILDREN", "ALL_AGES"];

export const COURSE_LIMITS = {
  titleMin: 5,
  titleMax: 160,
  summaryMin: 10,
  summaryMax: 300,
  descriptionMin: 50,
  descriptionMax: 10000,
  outcomesMax: 3000,
  languageMax: 40,
  maxStudentsMax: 1000,
  sessionTitleMax: 160,
  sessionDescriptionMax: 2000,
  sessionMinMinutes: 15,
  sessionMaxMinutes: 480,
  sessionsMax: 200,
} as const;

/* ── shapes ────────────────────────────────────────────────────── */

export interface CourseCard {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: { id: string; name: string; slug: string; emoji: string | null; color: string | null } | null;
  language: string;
  level: CourseLevel;
  audience: CourseAudience;
  coverUrl: string | null;
  teacher: { id: string; name: string; avatarUrl: string | null };
  status: CourseStatus;
  /** The next class that hasn't started, or null. */
  nextSessionAt: string | null;
  sessionCount: number;
  enrollmentCount: number;
  maxStudents: number | null;
  isFull: boolean;
  /** 0 = free. In `currency`, in cents. */
  priceCents: number;
  /** The platform's currency (lower case, e.g. "usd"). */
  currency: string;
  acceptsDonations: boolean;
  publishedAt: string | null;
  isTeacher: boolean;
  enrolled: boolean;
  /** Learners' star rating (part 7). Average is null until someone rates it. */
  rating: { average: number | null; count: number };
  /** One learner at a time: a private, one-to-one course. */
  isOneToOne: boolean;
  /** SCHEDULED: dated classes. SELF_PACED: lessons at the learner's own pace (lib/course-curriculum). */
  pacing: CoursePacing;
}

export interface CourseSessionDto {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  /** SCHEDULED becomes COMPLETED once its end has passed. */
  status: CourseSessionStatus;
  cancelledReason: string | null;
  /** The teacher records this class; joining asks for consent (part 9). */
  recorded: boolean;
  /**
   * Where the class happens. Only for the teacher and enrolled learners
   * (null for everyone else). The two-way classroom needs a LiveKit
   * server and is pending; until then a class uses one of the
   * teacher's broadcasts and/or a meeting link.
   */
  classroom: SessionClassroom | null;
}

export interface SessionClassroom {
  liveStream: { slug: string; title: string; status: "IDLE" | "LIVE" | "ENDED" } | null;
  meetingUrl: string | null;
  /** From 15 minutes before the start to 15 minutes after the end. */
  joinOpen: boolean;
}

/** Join window: 15 minutes either side of the class. */
const JOIN_EARLY_MS = 15 * 60_000;
const JOIN_LATE_MS = 15 * 60_000;

function joinOpen(s: { startsAt: Date; durationMin: number; status: CourseSessionStatus }, now = Date.now()): boolean {
  if (s.status !== "SCHEDULED") return false;
  const start = s.startsAt.getTime();
  const end = start + s.durationMin * 60_000;
  return now >= start - JOIN_EARLY_MS && now <= end + JOIN_LATE_MS;
}

type SessionRow = {
  id: string;
  title: string;
  description: string | null;
  startsAt: Date;
  durationMin: number;
  status: CourseSessionStatus;
  cancelledReason: string | null;
  recorded?: boolean;
  liveStreamId?: string | null;
  meetingUrl?: string | null;
};

/** Classroom details for sessions, for viewers allowed to see them. */
/**
 * The meeting's site only ("https://zoom.us/"), for learners: enough to show
 * "Video meeting on zoom.us", while the link itself comes from Join, which
 * checks the time window, records attendance and asks for recording consent.
 */
function meetingSiteOnly(url: string | null): string | null {
  if (!url) return null;
  try {
    return `${new URL(url).origin}/`;
  } catch {
    return null;
  }
}

async function classrooms(rows: SessionRow[], forTeacher = false): Promise<Map<string, SessionClassroom>> {
  const ids = [...new Set(rows.map((r) => r.liveStreamId).filter((v): v is string => !!v))];
  const streams = ids.length
    ? await prisma.liveStream.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, title: true, status: true } })
    : [];
  const byId = new Map(streams.map((s) => [s.id, { slug: s.slug, title: s.title, status: s.status }]));
  return new Map(
    rows.map((r) => [
      r.id,
      {
        liveStream: r.liveStreamId ? (byId.get(r.liveStreamId) ?? null) : null,
        meetingUrl: forTeacher ? (r.meetingUrl ?? null) : meetingSiteOnly(r.meetingUrl ?? null),
        joinOpen: joinOpen(r),
      },
    ]),
  );
}

export interface CourseDetail extends CourseCard {
  description: string;
  /** What a learner will be able to do by the end ("learning outcomes"), one per line. */
  outcomes: string | null;
  /** The course's length, from its classes that weren't cancelled. */
  duration: { classes: number; totalMinutes: number; firstAt: string | null; lastAt: string | null };
  timezone: string;
  /** For the teacher: why it was sent back or taken down. */
  reviewNote: string | null;
  /** One-to-one: enrolled learners book times from the teacher's availability (lib/course-booking). */
  bookable: boolean;
  /** Length of a booked class, in minutes (null when not bookable). */
  bookingMinutes: number | null;
  /** Group classes, plus the viewer's own booked one-to-one classes (the teacher sees all). */
  sessions: CourseSessionDto[];
  me: {
    isTeacher: boolean;
    /** The member themself is enrolled. */
    enrolled: boolean;
    /** Null when the member can enrol themself. */
    enrollBlockedReason: string | null;
    /**
     * Who the member can enrol: themself and each of their children,
     * with whether they're in and, if not, why they can't join.
     */
    learners: CourseLearner[];
    canEdit: boolean;
    canSubmit: boolean;
    /** How much learning material there is. Null unless the member is the teacher or enrolled. */
    materialCount: number | null;
  };
  /**
   * Whether paid places and donations can be paid for right now. Paid
   * courses are bought on the website (question 1.7); the app links there.
   */
  paymentsEnabled: boolean;
}

export interface CourseLearner {
  /** "self", or the child's profile id. */
  key: string;
  name: string;
  isChild: boolean;
  enrolled: boolean;
  /** Null when this learner can be enrolled (or already is). */
  blockedReason: string | null;
}

const CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  language: true,
  level: true,
  audience: true,
  coverUrl: true,
  teacherId: true,
  teacherNameSnapshot: true,
  status: true,
  sessionCount: true,
  pacing: true,
  enrollmentCount: true,
  maxStudents: true,
  priceCents: true,
  acceptsDonations: true,
  publishedAt: true,
  ratingCount: true,
  ratingSum: true,
  category: { select: { id: true, name: true, slug: true, emoji: true, color: true } },
  teacher: { select: { displayName: true, avatarUrl: true } },
} satisfies Prisma.CourseSelect;

type CardRow = Prisma.CourseGetPayload<{ select: typeof CARD_SELECT }>;

async function toCards(rows: CardRow[], viewerId: string | null): Promise<CourseCard[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const now = new Date();
  const [mask, next, mine, pay] = await Promise.all([
    getMasker(),
    prisma.courseSession.groupBy({
      by: ["courseId"],
      // Group classes only: a booked one-to-one is nobody else's business.
      where: { courseId: { in: ids }, status: "SCHEDULED", startsAt: { gt: now }, enrollmentId: null },
      _min: { startsAt: true },
    }),
    viewerId
      ? prisma.courseEnrollment.findMany({
          where: { courseId: { in: ids }, studentId: viewerId, status: "ACTIVE" },
          select: { courseId: true },
        })
      : Promise.resolve([]),
    coursePayments(),
  ]);
  const nextBy = new Map(next.map((n) => [n.courseId, n._min.startsAt]));
  const enrolled = new Set(mine.map((m) => m.courseId));
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: mask(r.title),
    summary: mask(r.summary),
    category: r.category,
    language: r.language,
    level: r.level,
    audience: r.audience,
    coverUrl: r.coverUrl,
    teacher: { id: r.teacherId, name: r.teacher?.displayName ?? r.teacherNameSnapshot, avatarUrl: r.teacher?.avatarUrl ?? null },
    status: r.status,
    nextSessionAt: nextBy.get(r.id)?.toISOString() ?? null,
    sessionCount: r.sessionCount,
    enrollmentCount: r.enrollmentCount,
    maxStudents: r.maxStudents,
    isFull: r.maxStudents !== null && r.enrollmentCount >= r.maxStudents,
    priceCents: r.priceCents,
    currency: pay.currency,
    acceptsDonations: r.acceptsDonations,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    isTeacher: !!viewerId && r.teacherId === viewerId,
    enrolled: enrolled.has(r.id),
    rating: ratingOf(r.ratingCount, r.ratingSum),
    isOneToOne: r.maxStudents === 1,
    pacing: r.pacing,
  }));
}

function sessionDto(s: SessionRow, rooms?: Map<string, SessionClassroom> | null): CourseSessionDto {
  const ends = new Date(s.startsAt.getTime() + s.durationMin * 60_000);
  return {
    id: s.id,
    title: s.title,
    description: s.description,
    startsAt: s.startsAt.toISOString(),
    endsAt: ends.toISOString(),
    durationMin: s.durationMin,
    status: s.status === "SCHEDULED" && ends < new Date() ? "COMPLETED" : s.status,
    cancelledReason: s.cancelledReason,
    recorded: !!s.recorded,
    classroom: rooms?.get(s.id) ?? null,
  };
}

/* ── catalogue ─────────────────────────────────────────────────── */

/** Published, by a teacher who is still verified. */
const LIVE: Prisma.CourseWhereInput = { status: "PUBLISHED", teacher: VERIFIED_TEACHER };

export interface CourseListQuery {
  viewerId: string | null;
  categoryId?: string | null;
  language?: string | null;
  level?: string | null;
  audience?: string | null;
  teacherId?: string | null;
  /** "one-to-one" (a single place) or "group". */
  format?: string | null;
  /** Only courses with no fee. */
  free?: boolean;
  q?: string | null;
  sort?: "new" | "soon" | "popular" | "rating";
  cursor?: string | null;
  take?: number;
}

export async function listCourses(q: CourseListQuery): Promise<{ items: CourseCard[]; nextCursor: string | null }> {
  const take = Math.min(50, Math.max(1, q.take ?? 20));
  const offset = q.cursor && /^o:\d{1,6}$/.test(q.cursor) ? Number(q.cursor.slice(2)) : 0;
  const text = q.q?.trim().slice(0, 100);
  const where: Prisma.CourseWhereInput = {
    ...LIVE,
    ...(q.categoryId ? { categoryId: q.categoryId } : {}),
    ...(q.language?.trim() ? { language: { contains: q.language.trim().slice(0, 40) } } : {}),
    ...(q.level && (COURSE_LEVELS as string[]).includes(q.level) ? { level: q.level as CourseLevel } : {}),
    ...(q.audience && (COURSE_AUDIENCES as string[]).includes(q.audience) ? { audience: q.audience as CourseAudience } : {}),
    ...(q.teacherId ? { teacherId: q.teacherId } : {}),
    ...(q.format === "one-to-one" ? { maxStudents: 1 } : q.format === "group" ? { AND: [{ OR: [{ maxStudents: null }, { maxStudents: { gt: 1 } }] }] } : {}),
    ...(q.free ? { priceCents: 0 } : {}),
    ...(text
      ? { OR: [{ title: { contains: text } }, { summary: { contains: text } }, { description: { contains: text } }, { teacherNameSnapshot: { contains: text } }] }
      : {}),
  };
  let rows: CardRow[];
  if (q.sort === "soon") {
    // Courses with a class coming up, soonest first, then the rest.
    const soon = await prisma.courseSession.groupBy({
      by: ["courseId"],
      where: { status: "SCHEDULED", startsAt: { gt: new Date() }, course: where, enrollmentId: null },
      _min: { startsAt: true },
      orderBy: { _min: { startsAt: "asc" } },
      take: 500,
    });
    const order = soon.map((s) => s.courseId);
    const page = order.slice(offset, offset + take + 1);
    const found = await prisma.course.findMany({ where: { id: { in: page } }, select: CARD_SELECT });
    const byId = new Map(found.map((f) => [f.id, f]));
    rows = page.map((id) => byId.get(id)).filter((x): x is CardRow => !!x);
  } else {
    rows = await prisma.course.findMany({
      where,
      orderBy:
        q.sort === "popular"
          ? [{ enrollmentCount: "desc" }, { publishedAt: "desc" }]
          : q.sort === "rating"
            ? // Best average first; between equal averages, the one more people rated.
              // Unrated courses (average 0) come last.
              [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { publishedAt: "desc" }]
            : [{ publishedAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: take + 1,
      select: CARD_SELECT,
    });
  }
  const items = await toCards(rows.slice(0, take), q.viewerId);
  return { items, nextCursor: rows.length > take ? `o:${offset + take}` : null };
}

type EnrolCourse = { id: string; status: CourseStatus; teacherId: string; audience: CourseAudience; maxStudents: number | null; enrollmentCount: number };

/** Why `learner` can't be enrolled, or null. `enrollment` is that learner's existing row, if any. */
/** A teacher's removal of a child whose profile was deleted and added again (see families.removeChild). */
async function removedMarker(courseId: string, parentId: string, childName: string) {
  return prisma.courseEnrollment.findUnique({
    where: { courseId_studentId_learnerKey: { courseId, studentId: parentId, learnerKey: removedMarkerKey(childName) } },
    select: { status: true },
  });
}

function enrollBlock(
  c: EnrolCourse,
  viewerId: string | null,
  learner: { child: { birthYear: number } | null },
  enrollment: { status: string } | null,
): string | null {
  if (!viewerId) return "Sign in to enrol.";
  if (c.teacherId === viewerId) return "This is your own course.";
  if (enrollment?.status === "ACTIVE") return null;
  if (enrollment?.status === "REMOVED") {
    return learner.child ? "The teacher has removed this child from the course." : "The teacher has removed you from this course.";
  }
  if (c.status !== "PUBLISHED") return "This course isn't taking new students.";
  const audience = learner.child ? childAudienceBlock(c.audience, learner.child.birthYear) : selfAudienceBlock(c.audience);
  if (audience) return audience;
  if (c.maxStudents !== null && c.enrollmentCount >= c.maxStudents) return "This course is full.";
  return null;
}

/** The member and their children, with each one's enrolment state for this course. */
async function learnersFor(c: EnrolCourse, viewerId: string | null): Promise<CourseLearner[]> {
  if (!viewerId) return [];
  const [me, children, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: viewerId }, select: { displayName: true } }),
    prisma.studentProfile.findMany({ where: { parentId: viewerId }, orderBy: { createdAt: "asc" } }),
    prisma.courseEnrollment.findMany({ where: { courseId: c.id, studentId: viewerId }, select: { learnerKey: true, status: true } }),
  ]);
  const byKey = new Map(rows.map((r) => [r.learnerKey, r]));
  const out: CourseLearner[] = [];
  const mine = byKey.get(SELF) ?? null;
  out.push({
    key: SELF,
    name: me?.displayName ?? "Me",
    isChild: false,
    enrolled: mine?.status === "ACTIVE",
    blockedReason: enrollBlock(c, viewerId, { child: null }, mine),
  });
  for (const ch of children) {
    const row = byKey.get(ch.id) ?? byKey.get(removedMarkerKey(ch.name)) ?? null;
    out.push({
      key: ch.id,
      name: ch.name,
      isChild: true,
      enrolled: row?.status === "ACTIVE",
      blockedReason: enrollBlock(c, viewerId, { child: ch }, row),
    });
  }
  return out;
}

/** By slug or id. Published ones are public; anything else is for its teacher (and enrolled students, once archived). */
export async function getCourse(slugOrId: string, viewerId: string | null): Promise<CourseDetail | null> {
  const c = await prisma.course.findFirst({
    where: { OR: [{ slug: slugOrId }, { id: slugOrId }] },
    select: {
      ...CARD_SELECT,
      description: true,
      outcomes: true,
      timezone: true,
      reviewNote: true,
      bookable: true,
      bookingMinutes: true,
      teacher: { select: { displayName: true, avatarUrl: true, isActive: true, bannedAt: true } },
    },
  });
  if (!c) return null;
  const isTeacher = !!viewerId && c.teacherId === viewerId;
  const learners = await learnersFor(c, viewerId);
  const self = learners.find((l) => l.key === SELF);
  const enrolled = !!self?.enrolled;
  const anyEnrolled = learners.some((l) => l.enrolled);
  const teacherOk = !!c.teacher?.isActive && !c.teacher.bannedAt && (await teacherStatus(c.teacherId)).verified;
  const visible =
    isTeacher || (c.status === "PUBLISHED" && teacherOk) || (anyEnrolled && (c.status === "PUBLISHED" || c.status === "ARCHIVED"));
  if (!visible) return null;

  const [card] = await toCards([c], viewerId);
  const [mask, sessions] = await Promise.all([
    getMasker(),
    prisma.courseSession.findMany({
      // Booked one-to-one classes: only the teacher and that learner (or their parent) see them.
      where: { courseId: c.id, ...visibleSessions(isTeacher ? "all" : await myEnrollmentIds(c.id, viewerId)) },
      orderBy: { startsAt: "asc" },
      take: COURSE_LIMITS.sessionsMax,
    }),
  ]);
  const rooms = isTeacher || anyEnrolled ? await classrooms(sessions, isTeacher) : null;
  const held = sessions.filter((x) => x.status !== "CANCELLED" && !x.enrollmentId);
  return {
    ...card,
    title: isTeacher ? c.title : card.title,
    summary: isTeacher ? c.summary : card.summary,
    description: isTeacher ? c.description : mask(c.description),
    outcomes: c.outcomes ? (isTeacher ? c.outcomes : mask(c.outcomes)) : null,
    duration: {
      classes: held.length,
      totalMinutes: held.reduce((n, x) => n + x.durationMin, 0),
      firstAt: held[0]?.startsAt.toISOString() ?? null,
      lastAt: held.length ? held[held.length - 1].startsAt.toISOString() : null,
    },
    timezone: c.timezone,
    reviewNote: isTeacher ? c.reviewNote : null,
    bookable: c.bookable,
    bookingMinutes: c.bookable ? c.bookingMinutes : null,
    // The classroom is for the teacher and enrolled learners only.
    sessions: sessions.map((x) => sessionDto(x, isTeacher || anyEnrolled ? rooms : null)),
    me: {
      isTeacher,
      enrolled,
      enrollBlockedReason: viewerId ? (self?.blockedReason ?? null) : "Sign in to enrol.",
      learners,
      canEdit: isTeacher && c.status !== "REMOVED",
      canSubmit: isTeacher && (c.status === "DRAFT" || c.status === "REJECTED"),
      materialCount: isTeacher || anyEnrolled ? await materialCount(c.id) : null,
    },
    paymentsEnabled: (await coursePayments()).enabled,
  };
}

/* ── teaching ──────────────────────────────────────────────────── */

export async function listMyCourses(teacherId: string): Promise<CourseCard[]> {
  const rows = await prisma.course.findMany({
    where: { teacherId },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: CARD_SELECT,
  });
  return toCards(rows, teacherId);
}

export interface CourseInput {
  title?: unknown;
  summary?: unknown;
  description?: unknown;
  /** Learning outcomes, one per line. Empty clears. */
  outcomes?: unknown;
  categoryId?: unknown;
  language?: unknown;
  level?: unknown;
  audience?: unknown;
  coverUrl?: unknown;
  maxStudents?: unknown;
  timezone?: unknown;
  priceCents?: unknown;
  acceptsDonations?: unknown;
  /** "SCHEDULED" (dated classes, the default) or "SELF_PACED" (lessons at your own pace). */
  pacing?: unknown;
  /** One-to-one: learners book times (lib/course-booking). */
  bookable?: unknown;
  /** 30, 45, 60, 90 or 120. */
  bookingMinutes?: unknown;
}

/** 0 (free), or a whole number of cents inside the platform's limits. */
async function cleanPrice(v: unknown): Promise<number> {
  if (v === null || v === undefined || v === "" || v === 0) return 0;
  const n = typeof v === "number" ? v : Number(v);
  const pay = await coursePayments();
  if (!Number.isInteger(n) || n < pay.minCents || n > pay.maxCents) {
    const cur = pay.currency.toUpperCase();
    throw new EducationError(
      `A price must be between ${(pay.minCents / 100).toFixed(2)} and ${(pay.maxCents / 100).toFixed(2)} ${cur}, or 0 for a free course.`,
    );
  }
  return n;
}

function text(v: unknown, field: string, min: number, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min) throw new EducationError(min <= 1 ? `${field} is required.` : `${field} needs at least ${min} characters.`);
  if (s.length > max) throw new EducationError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s;
}

function cleanPacing(v: unknown): CoursePacing {
  if (v === "SCHEDULED" || v === "SELF_PACED") return v;
  throw new EducationError("Choose dated classes or at your own pace.");
}

function cleanOutcomes(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new EducationError("Learning outcomes must be text.");
  const lines = v
    .split("\n")
    .map((l) => l.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean);
  const s = lines.join("\n");
  if (s.length > COURSE_LIMITS.outcomesMax) throw new EducationError(`Keep the learning outcomes under ${COURSE_LIMITS.outcomesMax} characters.`);
  if (lines.length > 20) throw new EducationError("List up to 20 learning outcomes.");
  return s || null;
}

function cleanCover(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !v.startsWith("/uploads/") || v.includes("..") || v.length > 500) {
    throw new EducationError("Upload the cover image first.");
  }
  return v;
}

function cleanMax(v: unknown): number | null {
  if (v === null || v === undefined || v === "" || v === 0) return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < 1 || n > COURSE_LIMITS.maxStudentsMax) {
    throw new EducationError(`The class size must be between 1 and ${COURSE_LIMITS.maxStudentsMax}, or empty for no limit.`);
  }
  return n;
}

async function assertAudience(teacherId: string, audience: CourseAudience): Promise<void> {
  if (!YOUNG.includes(audience)) return;
  const s = await teacherStatus(teacherId);
  if (!s.worksWithChildren) {
    throw new EducationError(
      "Courses for children and teenagers need a teacher verified to work with children (with a background check). Update your verification under Settings → Verification.",
      403,
    );
  }
}

async function noBannedWords(...parts: string[]): Promise<void> {
  if (await containsBannedWord(parts.join("\n"))) {
    throw new EducationError("Your course contains a word that isn't allowed on World We Care. Please reword it.");
  }
}

async function newSlug(title: string): Promise<string> {
  const base = (slugify(title) || "course").slice(0, 60);
  return `${base}-${randomBytes(3).toString("hex")}`;
}

export async function createCourse(teacher: { id: string; displayName: string }, input: CourseInput): Promise<CourseDetail> {
  await requireTeacher(teacher.id);
  const title = text(input.title, "Title", COURSE_LIMITS.titleMin, COURSE_LIMITS.titleMax);
  const summary = text(input.summary, "Summary", COURSE_LIMITS.summaryMin, COURSE_LIMITS.summaryMax);
  const description = text(input.description, "Description", COURSE_LIMITS.descriptionMin, COURSE_LIMITS.descriptionMax);
  const language = text(input.language, "Teaching language", 2, COURSE_LIMITS.languageMax);
  const outcomes = cleanOutcomes(input.outcomes);
  const level = input.level === undefined ? "ALL_LEVELS" : input.level;
  if (!(COURSE_LEVELS as unknown[]).includes(level)) throw new EducationError("Choose a level.");
  const audience = input.audience === undefined ? "ADULTS" : input.audience;
  if (!(COURSE_AUDIENCES as unknown[]).includes(audience)) throw new EducationError("Choose who the course is for.");
  await assertAudience(teacher.id, audience as CourseAudience);
  await noBannedWords(title, summary, description, outcomes ?? "");
  const profile = await prisma.teacherProfile.findUnique({ where: { userId: teacher.id }, select: { timezone: true } });
  const timezone = cleanTimezone(input.timezone) ?? profile?.timezone ?? "UTC";

  const row = await prisma.course.create({
    data: {
      slug: await newSlug(title),
      teacherId: teacher.id,
      teacherNameSnapshot: teacher.displayName.slice(0, 120),
      categoryId: await validCourseCategoryId(input.categoryId).catch((e: Error) => {
        throw new EducationError(e.message);
      }),
      title,
      summary,
      description,
      outcomes,
      language,
      level: level as CourseLevel,
      audience: audience as CourseAudience,
      coverUrl: cleanCover(input.coverUrl),
      maxStudents: cleanMax(input.maxStudents),
      timezone,
      priceCents: await cleanPrice(input.priceCents),
      acceptsDonations: input.acceptsDonations === undefined ? true : input.acceptsDonations === true,
      pacing: input.pacing === undefined ? "SCHEDULED" : cleanPacing(input.pacing),
      ...bookingFields(input),
    },
    select: { id: true },
  });
  return (await getCourse(row.id, teacher.id))!;
}

async function ownCourse(id: string, teacherId: string) {
  const c = await prisma.course.findFirst({ where: { OR: [{ id }, { slug: id }] } });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  if (c.teacherId !== teacherId) throw new EducationError("Only the course's teacher can do that.", 403);
  if (c.status === "REMOVED") throw new EducationError("This course was taken down by the Education team.", 403);
  return c;
}

export async function updateCourse(id: string, teacherId: string, input: CourseInput): Promise<CourseDetail> {
  await requireTeacher(teacherId);
  const c = await ownCourse(id, teacherId);
  const data: Prisma.CourseUpdateInput = {};
  if (input.title !== undefined) data.title = text(input.title, "Title", COURSE_LIMITS.titleMin, COURSE_LIMITS.titleMax);
  if (input.summary !== undefined) data.summary = text(input.summary, "Summary", COURSE_LIMITS.summaryMin, COURSE_LIMITS.summaryMax);
  if (input.description !== undefined) {
    data.description = text(input.description, "Description", COURSE_LIMITS.descriptionMin, COURSE_LIMITS.descriptionMax);
  }
  if (input.language !== undefined) data.language = text(input.language, "Teaching language", 2, COURSE_LIMITS.languageMax);
  if (input.outcomes !== undefined) data.outcomes = cleanOutcomes(input.outcomes);
  if (input.level !== undefined) {
    if (!(COURSE_LEVELS as unknown[]).includes(input.level)) throw new EducationError("Choose a level.");
    data.level = input.level as CourseLevel;
  }
  if (input.audience !== undefined) {
    if (!(COURSE_AUDIENCES as unknown[]).includes(input.audience)) throw new EducationError("Choose who the course is for.");
    await assertAudience(teacherId, input.audience as CourseAudience);
    data.audience = input.audience as CourseAudience;
  }
  if (input.categoryId !== undefined) {
    const categoryId = await validCourseCategoryId(input.categoryId).catch((e: Error) => {
      throw new EducationError(e.message);
    });
    data.category = categoryId ? { connect: { id: categoryId } } : { disconnect: true };
  }
  if (input.coverUrl !== undefined) data.coverUrl = cleanCover(input.coverUrl);
  if (input.maxStudents !== undefined) {
    const max = cleanMax(input.maxStudents);
    if (max !== null && max < c.enrollmentCount) {
      throw new EducationError(`${c.enrollmentCount} students are already enrolled. The class size can't be smaller than that.`);
    }
    data.maxStudents = max;
  }
  if (input.timezone !== undefined) {
    const tz = cleanTimezone(input.timezone);
    if (!tz) throw new EducationError("Pick a time zone from the list.");
    data.timezone = tz;
  }
  if (input.priceCents !== undefined) data.priceCents = await cleanPrice(input.priceCents);
  if (input.acceptsDonations !== undefined) data.acceptsDonations = input.acceptsDonations === true;
  if (input.pacing !== undefined) data.pacing = cleanPacing(input.pacing);
  Object.assign(data, bookingFields(input, c));
  await noBannedWords(
    (data.title as string | undefined) ?? c.title,
    (data.summary as string | undefined) ?? c.summary,
    (data.description as string | undefined) ?? c.description,
    (data.outcomes as string | null | undefined) ?? c.outcomes ?? "",
  );
  // A live course changed after it was approved (PDF 7.6, "review and approve
  // courses"). Opening it to children or teenagers goes back to review first:
  // it pauses until the team agrees. Other changes stay up, and the team is
  // told what changed so they can look.
  const live = c.status === "PUBLISHED" || c.status === "ARCHIVED";
  const nowYoung = data.audience !== undefined && YOUNG.includes(data.audience as CourseAudience) && data.audience !== c.audience;
  if (live && nowYoung) {
    Object.assign(data, { status: "PENDING", submittedAt: new Date(), reviewNote: null });
  }
  await prisma.course.update({ where: { id: c.id }, data });
  if (live) {
    const watched: Array<[keyof typeof data, string]> = [
      ["title", "title"], ["summary", "summary"], ["description", "description"], ["outcomes", "outcomes"],
      ["audience", "who it's for"], ["level", "level"], ["language", "language"], ["category", "subject"], ["priceCents", "price"], ["pacing", "dated classes or own pace"],
    ];
    const newCategoryId =
      data.category === undefined ? undefined : ((data.category as { connect?: { id: string } }).connect?.id ?? null);
    const changed = watched
      .filter(([k]) =>
        k === "category"
          ? newCategoryId !== undefined && newCategoryId !== c.categoryId
          : data[k] !== undefined && JSON.stringify(data[k]) !== JSON.stringify((c as Record<string, unknown>)[k as string]),
      )
      .map(([, w]) => w);
    if (nowYoung || changed.length) {
      await createForAdminsAllowed("education.manage", {
        type: "COURSE_PENDING",
        title: nowYoung ? "A live course now includes children: waiting for review" : "A live course was edited",
        message: `"${(((data.title as string | undefined) ?? c.title)).slice(0, 80)}" by ${c.teacherNameSnapshot}${changed.length ? `. Changed: ${changed.join(", ")}` : ""}`,
        actionUrl: `/admin/education/courses/${c.id}`,
      });
    }
  }
  return (await getCourse(c.id, teacherId))!;
}

/** DRAFT or REJECTED → PENDING; the Education team is told. */
export async function submitCourse(id: string, teacherId: string): Promise<CourseDetail> {
  await requireTeacher(teacherId);
  const c = await ownCourse(id, teacherId);
  if (c.status !== "DRAFT" && c.status !== "REJECTED") throw new EducationError("This course has already been sent for review.");
  // A self-paced course needs no dated classes, but it is its lessons (lib/course-curriculum): at least one.
  if (c.pacing === "SELF_PACED" && (await prisma.courseLesson.count({ where: { courseId: c.id } })) === 0) {
    throw new EducationError("Add at least one lesson before sending a self-paced course for review.");
  }
  await assertAudience(teacherId, c.audience);
  await prisma.course.update({ where: { id: c.id }, data: { status: "PENDING", submittedAt: new Date() } });
  await createForAdminsAllowed("education.manage", {
    type: "COURSE_PENDING",
    title: "A course is waiting for review",
    message: `"${c.title.slice(0, 80)}" by ${c.teacherNameSnapshot}`,
    actionUrl: `/admin/education/courses/${c.id}`,
  });
  return (await getCourse(c.id, teacherId))!;
}

/** Take a published course off the catalogue, or put it back. */
export async function setCourseArchived(id: string, teacherId: string, archived: boolean): Promise<CourseDetail> {
  const c = await ownCourse(id, teacherId);
  if (archived) {
    if (c.status !== "PUBLISHED") throw new EducationError("Only a published course can be archived.");
    await prisma.course.update({ where: { id: c.id }, data: { status: "ARCHIVED" } });
  } else {
    if (c.status !== "ARCHIVED") throw new EducationError("This course isn't archived.");
    await requireTeacher(teacherId);
    await prisma.course.update({ where: { id: c.id }, data: { status: "PUBLISHED" } });
  }
  return (await getCourse(c.id, teacherId))!;
}

/** Only a course nobody ever enrolled in, that was never published. */
export async function deleteCourse(id: string, teacherId: string): Promise<void> {
  const c = await ownCourse(id, teacherId);
  if (c.publishedAt || (await prisma.courseEnrollment.count({ where: { courseId: c.id } })) > 0) {
    throw new EducationError("A course that has been published can't be deleted. Archive it instead.");
  }
  await deleteMaterialFilesFor({ courseId: c.id });
  await prisma.course.delete({ where: { id: c.id } });
}

/* ── sessions ─────────────────────────────────────────────────── */

export interface SessionInput {
  title?: unknown;
  description?: unknown;
  startsAt?: unknown;
  durationMin?: unknown;
  /** One of the teacher's own broadcasts (slug); null unlinks. */
  liveStreamSlug?: unknown;
  /** An https meeting link (Zoom, Meet, Jitsi…); null clears. */
  meetingUrl?: unknown;
  /** The teacher will record the class. Learners agree to it when they join. */
  recorded?: unknown;
}

async function cleanSessionStream(v: unknown, teacherId: string): Promise<string | null> {
  if (v === null || v === "" ) return null;
  if (typeof v !== "string") throw new EducationError("Pick one of your broadcasts.");
  const s = await prisma.liveStream.findUnique({ where: { slug: v.trim() }, select: { id: true, ownerUserId: true, status: true, visibility: true } });
  if (!s || s.ownerUserId !== teacherId) throw new EducationError("You can only link one of your own broadcasts.");
  if (s.status === "ENDED") throw new EducationError("That broadcast has ended. Set up a new one for the class.");
  // A class is for its enrolled students (requirement 4.4): its broadcast leaves the public live
  // list. Only the teacher and enrolled learners are given its address.
  if (s.visibility === "PUBLIC") await prisma.liveStream.update({ where: { id: s.id }, data: { visibility: "UNLISTED" } });
  return s.id;
}

function cleanMeetingUrl(v: unknown): string | null {
  if (v === null || v === "") return null;
  if (typeof v !== "string" || v.length > 500) throw new EducationError("That meeting link isn't valid.");
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "https:") throw new Error();
    return u.toString();
  } catch {
    throw new EducationError("The meeting link must start with https://.");
  }
}

function cleanStart(v: unknown): Date {
  const d = typeof v === "string" || typeof v === "number" ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) throw new EducationError("Pick a date and time for the class.");
  if (d.getTime() < Date.now() - 60_000) throw new EducationError("The class has to start in the future.");
  if (d.getTime() > Date.now() + 2 * 365 * 24 * 3600_000) throw new EducationError("Classes can be scheduled up to two years ahead.");
  return d;
}

function cleanDuration(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < COURSE_LIMITS.sessionMinMinutes || n > COURSE_LIMITS.sessionMaxMinutes) {
    throw new EducationError(
      `A class lasts between ${COURSE_LIMITS.sessionMinMinutes} minutes and ${COURSE_LIMITS.sessionMaxMinutes / 60} hours.`,
    );
  }
  return n;
}

async function recountSessions(courseId: string): Promise<void> {
  // The catalogue's count is of group classes; booked one-to-ones are private.
  const n = await prisma.courseSession.count({ where: { courseId, status: { not: "CANCELLED" }, enrollmentId: null } });
  await prisma.course.update({ where: { id: courseId }, data: { sessionCount: n } });
}

/** Accounts with an active place; for a booked one-to-one class (`enrollmentId`), only that learner's. */
async function studentIds(courseId: string, enrollmentId?: string | null): Promise<string[]> {
  const rows = await prisma.courseEnrollment.findMany({
    where: { courseId, status: "ACTIVE", ...(enrollmentId ? { id: enrollmentId } : {}) },
    select: { studentId: true },
  });
  return rows.map((r) => r.studentId);
}

export async function addSession(courseId: string, teacherId: string, input: SessionInput): Promise<CourseDetail> {
  await requireTeacher(teacherId);
  const c = await ownCourse(courseId, teacherId);
  if (c.status === "ARCHIVED") throw new EducationError("Put the course back on the catalogue before adding classes.");
  if ((await prisma.courseSession.count({ where: { courseId: c.id } })) >= COURSE_LIMITS.sessionsMax) {
    throw new EducationError(`A course can have up to ${COURSE_LIMITS.sessionsMax} classes.`);
  }
  const title = text(input.title, "Class title", 2, COURSE_LIMITS.sessionTitleMax);
  const description =
    typeof input.description === "string" && input.description.trim()
      ? text(input.description, "Class description", 1, COURSE_LIMITS.sessionDescriptionMax)
      : null;
  await noBannedWords(title, description ?? "");
  const startsAt = cleanStart(input.startsAt);
  await prisma.courseSession.create({
    data: {
      courseId: c.id,
      title,
      description,
      startsAt,
      durationMin: cleanDuration(input.durationMin),
      liveStreamId: input.liveStreamSlug === undefined ? null : await cleanSessionStream(input.liveStreamSlug, teacherId),
      meetingUrl: input.meetingUrl === undefined ? null : cleanMeetingUrl(input.meetingUrl),
      recorded: input.recorded === true,
    },
  });
  await recountSessions(c.id);
  if (c.status === "PUBLISHED") {
    await createManyUserNotifications(await studentIds(c.id), {
      type: "COURSE_UPDATE",
      title: `New class in "${c.title.slice(0, 60)}"`,
      body: title,
      actionUrl: `/education/courses/${c.slug}`,
    });
  }
  return (await getCourse(c.id, teacherId))!;
}

async function ownSession(courseId: string, sessionId: string, teacherId: string) {
  const c = await ownCourse(courseId, teacherId);
  const s = await prisma.courseSession.findFirst({ where: { id: sessionId, courseId: c.id } });
  if (!s) throw new EducationError("That class isn't there any more.", 404);
  return { c, s };
}

export async function updateSession(courseId: string, sessionId: string, teacherId: string, input: SessionInput): Promise<CourseDetail> {
  await requireTeacher(teacherId);
  const { c, s } = await ownSession(courseId, sessionId, teacherId);
  if (s.status !== "SCHEDULED") throw new EducationError("A cancelled class can't be changed.");
  if (s.startsAt.getTime() + s.durationMin * 60_000 < Date.now()) throw new EducationError("This class has already happened.");
  const data: Prisma.CourseSessionUpdateInput = {};
  if (input.title !== undefined) data.title = text(input.title, "Class title", 2, COURSE_LIMITS.sessionTitleMax);
  if (input.description !== undefined) {
    data.description =
      typeof input.description === "string" && input.description.trim()
        ? text(input.description, "Class description", 1, COURSE_LIMITS.sessionDescriptionMax)
        : null;
  }
  if (input.startsAt !== undefined) data.startsAt = cleanStart(input.startsAt);
  if (input.durationMin !== undefined) data.durationMin = cleanDuration(input.durationMin);
  if (input.liveStreamSlug !== undefined) data.liveStreamId = await cleanSessionStream(input.liveStreamSlug, teacherId);
  if (input.meetingUrl !== undefined) data.meetingUrl = cleanMeetingUrl(input.meetingUrl);
  if (input.recorded !== undefined && (input.recorded === true) !== s.recorded) {
    // Learners who already joined agreed (or not) to what was said then.
    if (s.startsAt.getTime() <= Date.now()) throw new EducationError("Recording can only be turned on or off before the class starts.");
    data.recorded = input.recorded === true;
  }
  await noBannedWords((data.title as string | undefined) ?? s.title, (data.description as string | null | undefined) ?? s.description ?? "");
  const moved = !!data.startsAt && (data.startsAt as Date).getTime() !== s.startsAt.getTime();
  // A new time means new reminders: the ones already sent were for the old one.
  if (moved) Object.assign(data, { dayReminderAt: null, hourReminderAt: null });
  await prisma.courseSession.update({ where: { id: s.id }, data });
  // Archived courses keep their students and classes, so they hear too.
  if (data.recorded === true && (c.status === "PUBLISHED" || c.status === "ARCHIVED")) {
    await createManyUserNotifications(await studentIds(c.id, s.enrollmentId), {
      type: "COURSE_UPDATE",
      title: `A class in "${c.title.slice(0, 60)}" will be recorded`,
      body: `${(data.title as string | undefined) ?? s.title}. You'll be asked to agree when you join.`,
      actionUrl: `/education/courses/${c.slug}`,
    });
  }
  const name = (data.title as string | undefined) ?? s.title;
  const longer = data.durationMin !== undefined && data.durationMin !== s.durationMin;
  const newLink =
    (data.meetingUrl !== undefined && data.meetingUrl !== s.meetingUrl) ||
    (data.liveStreamId !== undefined && data.liveStreamId !== s.liveStreamId);
  if ((moved || longer || newLink) && c.status !== "DRAFT" && c.status !== "REMOVED") {
    const { classAudience, notifyClassTime } = await import("./class-times");
    const startsAt = (data.startsAt as Date | undefined) ?? s.startsAt;
    const minutes = (data.durationMin as number | undefined) ?? s.durationMin;
    // Each reader gets the new time in their own time zone (or the course's, named); a booked one-to-one tells only its learner.
    await notifyClassTime(await classAudience(c.id, s.enrollmentId), startsAt, c.timezone, {
      type: "COURSE_UPDATE",
      title: moved
        ? `A class in "${c.title.slice(0, 60)}" moved`
        : longer
          ? `A class in "${c.title.slice(0, 60)}" changed length`
          : `A class in "${c.title.slice(0, 60)}" has a new joining link`,
      body: (at) => `${name} · ${at} · ${minutes} min`,
      actionUrl: `/education/courses/${c.slug}`,
      emailLabel: "See the class",
    });
  }
  return (await getCourse(c.id, teacherId))!;
}

export async function cancelSession(courseId: string, sessionId: string, teacherId: string, reason: unknown): Promise<CourseDetail> {
  const { c, s } = await ownSession(courseId, sessionId, teacherId);
  if (s.status === "CANCELLED") return (await getCourse(c.id, teacherId))!;
  const why = typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 500) : null;
  await prisma.courseSession.update({ where: { id: s.id }, data: { status: "CANCELLED", cancelledReason: why } });
  await recountSessions(c.id);
  if (s.enrollmentId) await closeBookingForSession(s.id, why);
  await createManyUserNotifications(await studentIds(c.id, s.enrollmentId), {
    type: "COURSE_UPDATE",
    title: `A class in "${c.title.slice(0, 60)}" was cancelled`,
    body: `${s.title}${why ? `: ${why}` : ""}`,
    actionUrl: `/education/courses/${c.slug}`,
    email: { label: "See the course" },
  });
  return (await getCourse(c.id, teacherId))!;
}

/* ── enrolment ────────────────────────────────────────────────── */

async function recountEnrollment(courseId: string): Promise<void> {
  const n = await prisma.courseEnrollment.count({ where: { courseId, status: "ACTIVE" } });
  await prisma.course.update({ where: { id: courseId }, data: { enrollmentCount: n } });
}

/**
 * Enrol the member (learner "self") or one of their children (the
 * child's profile id). A child needs `parentConsent: true`.
 */
export async function enroll(
  courseId: string,
  user: { id: string; displayName: string },
  opts: { learner?: unknown; parentConsent?: unknown } = {},
): Promise<CourseDetail> {
  const c = await prisma.course.findFirst({ where: { OR: [{ id: courseId }, { slug: courseId }] } });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  const key = typeof opts.learner === "string" && opts.learner && opts.learner !== SELF ? opts.learner : SELF;
  const child =
    key === SELF ? null : await prisma.studentProfile.findFirst({ where: { id: key, parentId: user.id } });
  if (key !== SELF && !child) throw new EducationError("That child's profile isn't there.", 404);
  const where = { courseId_studentId_learnerKey: { courseId: c.id, studentId: user.id, learnerKey: key } };
  const existing = (await prisma.courseEnrollment.findUnique({ where, select: { status: true } })) ?? (child ? await removedMarker(c.id, user.id, child.name) : null);
  if (existing?.status === "ACTIVE") return (await getCourse(c.id, user.id))!;
  if (!(await teacherStatus(c.teacherId)).verified) throw new EducationError("This course isn't taking new students.");
  const blocked = enrollBlock(c, user.id, { child }, existing);
  if (blocked) throw new EducationError(blocked, 403);
  if (c.priceCents > 0) {
    throw new EducationError("This is a paid course. Buy a place on the World We Care website.", 403);
  }
  if (child && opts.parentConsent !== true) {
    throw new EducationError("As their parent or guardian, confirm that you agree to your child joining this course.");
  }
  const name = (child?.name ?? user.displayName).slice(0, 120);
  const now = new Date();
  await prisma.courseEnrollment.upsert({
    where,
    create: {
      courseId: c.id,
      studentId: user.id,
      studentNameSnapshot: name,
      learnerKey: key,
      studentProfileId: child?.id ?? null,
      parentConsentAt: child ? now : null,
    },
    update: { status: "ACTIVE", enrolledAt: now, cancelledAt: null, studentNameSnapshot: name, parentConsentAt: child ? now : null },
  });
  await recountEnrollment(c.id);
  // A full course can go over by one under a race; the count is recounted, not trusted.
  await createUserNotification({
    userId: c.teacherId,
    type: "COURSE_UPDATE",
    title: child
      ? `${user.displayName} enrolled their child ${child.name} in "${c.title.slice(0, 60)}"`
      : `${user.displayName} enrolled in "${c.title.slice(0, 60)}"`,
    actionUrl: `/education/teach/${c.id}`,
  });
  // The learner's confirmation, as a paid place gets (a child's goes to the parent's account).
  await createUserNotification({
    userId: user.id,
    type: "COURSE_UPDATE",
    title: child ? `${child.name} is enrolled in "${c.title.slice(0, 60)}"` : `You're enrolled in "${c.title.slice(0, 60)}"`,
    body: "The place is confirmed. Class times and reminders will show on the course page.",
    actionUrl: `/education/courses/${c.slug}`,
    email: { label: "See the course" },
  });
  return (await getCourse(c.id, user.id))!;
}

export async function leaveCourse(courseId: string, userId: string, learner?: unknown): Promise<CourseDetail | null> {
  const c = await prisma.course.findFirst({ where: { OR: [{ id: courseId }, { slug: courseId }] }, select: { id: true } });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  const key = typeof learner === "string" && learner ? learner : SELF;
  const e = await prisma.courseEnrollment.findUnique({
    where: { courseId_studentId_learnerKey: { courseId: c.id, studentId: userId, learnerKey: key } },
  });
  if (e?.status === "ACTIVE") {
    await prisma.courseEnrollment.update({ where: { id: e.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    await recountEnrollment(c.id);
  }
  return getCourse(c.id, userId);
}

export async function listRoster(courseId: string, teacherId: string) {
  // The families on a course are for a teacher who is still verified.
  await requireTeacher(teacherId);
  const c = await ownCourse(courseId, teacherId);
  const rows = await prisma.courseEnrollment.findMany({
    where: { courseId: c.id, status: { in: ["ACTIVE", "REMOVED"] } },
    orderBy: { enrolledAt: "asc" },
    take: 2000,
    select: {
      id: true,
      studentId: true,
      studentNameSnapshot: true,
      status: true,
      enrolledAt: true,
      removedReason: true,
      studentProfile: { select: { name: true, birthYear: true } },
      student: { select: { displayName: true, avatarUrl: true } },
    },
  });
  const year = new Date().getUTCFullYear();
  return rows.map((r) => {
    const child = r.studentProfile;
    return {
      id: r.id,
      /** The account to contact: the student, or a child's parent. */
      studentId: r.studentId,
      name: child?.name ?? r.student?.displayName ?? r.studentNameSnapshot,
      avatarUrl: child ? null : (r.student?.avatarUrl ?? null),
      /** Set for a child: their parent, who is the only person the teacher deals with. */
      parent: child ? { id: r.studentId, name: r.student?.displayName ?? "Parent" } : null,
      /** A child's age this year (from the birth year), or null for an adult. */
      childAge: child ? year - child.birthYear : null,
      status: r.status,
      enrolledAt: r.enrolledAt.toISOString(),
      removedReason: r.removedReason,
    };
  });
}

export async function removeStudent(courseId: string, enrollmentId: string, teacherId: string, reason: unknown) {
  const c = await ownCourse(courseId, teacherId);
  const e = await prisma.courseEnrollment.findFirst({ where: { id: enrollmentId, courseId: c.id } });
  if (!e) throw new EducationError("That student isn't enrolled.", 404);
  if (e.status === "ACTIVE") {
    const why = typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 500) : null;
    await prisma.courseEnrollment.update({ where: { id: e.id }, data: { status: "REMOVED", removedReason: why } });
    await recountEnrollment(c.id);
    await createUserNotification({
      userId: e.studentId,
      type: "COURSE_UPDATE",
      title: e.studentProfileId
        ? `${e.studentNameSnapshot} was removed from "${c.title.slice(0, 60)}"`
        : `You were removed from "${c.title.slice(0, 60)}"`,
      body: why,
      actionUrl: "/education",
    });
  }
  return listRoster(c.id, teacherId);
}

/** The student's side: what they're enrolled in, and their next classes. */
export async function myLearning(userId: string) {
  const enrolments = await prisma.courseEnrollment.findMany({
    where: { studentId: userId, status: "ACTIVE", course: { status: { in: ["PUBLISHED", "ARCHIVED"] } } },
    orderBy: { enrolledAt: "desc" },
    take: 400,
    select: { id: true, learnerKey: true, studentProfile: { select: { name: true } }, course: { select: CARD_SELECT } },
  });
  const progress = await progressFor(enrolments.map((e) => ({ id: e.id, courseId: e.course.id })));
  // One card per course, listing which of the family are in it, each with their progress.
  const learnersBy = new Map<string, { key: string; name: string | null; progress: LearnerProgress | null }[]>();
  const rowsBy = new Map<string, CardRow>();
  for (const e of enrolments) {
    rowsBy.set(e.course.id, e.course);
    learnersBy.set(e.course.id, [
      ...(learnersBy.get(e.course.id) ?? []),
      { key: e.learnerKey, name: e.studentProfile?.name ?? null, progress: progress.get(e.id) ?? null },
    ]);
  }
  const material = await materialsForLearning([...rowsBy.keys()], enrolments.map((e) => e.id));
  const courses = (await toCards([...rowsBy.values()], userId)).map((c) => ({
    ...c,
    /** Who is enrolled: "self" (name null) and/or children. */
    learners: learnersBy.get(c.id) ?? [],
    materialCount: material.counts.get(c.id) ?? 0,
  }));
  const upcoming = await prisma.courseSession.findMany({
    where: {
      courseId: { in: courses.map((c) => c.id) },
      status: "SCHEDULED",
      startsAt: { gt: new Date(Date.now() - 4 * 3600_000) },
      ...visibleSessions(enrolments.map((e) => e.id)),
    },
    orderBy: { startsAt: "asc" },
    take: 50,
    select: {
      id: true, title: true, description: true, startsAt: true, durationMin: true, status: true, cancelledReason: true,
      courseId: true, liveStreamId: true, meetingUrl: true, recorded: true,
    },
  });
  const byId = new Map(courses.map((c) => [c.id, c]));
  const rooms = await classrooms(upcoming);
  return {
    courses,
    upcoming: upcoming
      .map((s) => ({ ...sessionDto(s, rooms), course: { id: s.courseId, slug: byId.get(s.courseId)?.slug ?? "", title: byId.get(s.courseId)?.title ?? "" } }))
      .filter((s) => s.status === "SCHEDULED"),
    /** The newest learning material across their courses. */
    recentMaterials: material.recent.map((m) => ({
      ...m,
      course: { id: m.course.id, slug: byId.get(m.course.id)?.slug ?? "", title: byId.get(m.course.id)?.title ?? "" },
    })),
  };
}

/* ── account deletion and export ─────────────────────────────── */

/** Before a student's account goes: recount the courses they were in. Their own courses go by cascade. */
export async function educationBeforeAccountDelete(userId: string): Promise<void> {
  const active = await prisma.courseEnrollment.findMany({ where: { studentId: userId, status: "ACTIVE" }, select: { courseId: true } });
  // Handed-in work goes with the enrolments; its files first.
  await deleteSubmissionFilesFor({ studentId: userId }).catch(() => undefined);
  await deleteSubmissionFilesFor({ teacherId: userId }).catch(() => undefined);
  const rated = await prisma.courseReview.findMany({ where: { userId }, select: { courseId: true } });
  await prisma.learningPlan.deleteMany({ where: { userId } }).catch(() => undefined);
  // Rows keyed by plain ids (no foreign key): lesson ticks, bookings, availability.
  const mine = await prisma.courseEnrollment.findMany({ where: { studentId: userId }, select: { id: true } });
  await prisma.lessonCompletion.deleteMany({ where: { enrollmentId: { in: mine.map((e) => e.id) } } }).catch(() => undefined);
  await prisma.bookingRequest.deleteMany({ where: { OR: [{ requestedById: userId }, { enrollmentId: { in: mine.map((e) => e.id) } }] } }).catch(() => undefined);
  await prisma.teacherAvailability.deleteMany({ where: { teacherId: userId } }).catch(() => undefined);
  await prisma.courseEnrollment.deleteMany({ where: { studentId: userId } });
  for (const a of active) await recountEnrollment(a.courseId).catch(() => undefined);
  // Their own courses' material files (the rows go with the courses).
  await deleteMaterialFilesFor({ teacherId: userId }).catch(() => undefined);
  // Their reviews go by cascade; the courses' averages are recounted after.
  if (rated.length) {
    await prisma.courseReview.deleteMany({ where: { userId } });
    for (const r of rated) await recountRatings(r.courseId).catch(() => undefined);
  }
  const taught = await prisma.course.findMany({ where: { teacherId: userId }, select: { id: true, title: true } });
  for (const t of taught) {
    await createManyUserNotifications(await studentIds(t.id), {
      type: "COURSE_UPDATE",
      title: `"${t.title.slice(0, 60)}" has ended`,
      body: "The teacher has left World We Care.",
      actionUrl: "/education",
      email: { label: "Find another course" },
    }).catch(() => undefined);
  }
}

export async function educationForExport(userId: string) {
  const [teacherProfile, coursesTaught, enrollments, children, materials, reviews, submissions, classMessages] = await Promise.all([
    prisma.teacherProfile.findUnique({ where: { userId } }),
    prisma.course.findMany({
      where: { teacherId: userId },
      select: {
        id: true, title: true, summary: true, description: true, language: true, level: true, audience: true,
        status: true, createdAt: true, publishedAt: true,
        sessions: { select: { title: true, startsAt: true, durationMin: true, status: true } },
      },
    }),
    prisma.courseEnrollment.findMany({
      where: { studentId: userId },
      select: {
        courseId: true, learnerKey: true, status: true, enrolledAt: true, cancelledAt: true, parentConsentAt: true,
        course: { select: { title: true } },
      },
    }),
    prisma.studentProfile.findMany({
      where: { parentId: userId },
      select: { id: true, name: true, birthYear: true, createdAt: true, planGoals: true, planSubjects: true, planHoursPerWeek: true, planNotes: true, planUpdatedAt: true },
    }),
    materialsForExport(userId),
    prisma.courseReview.findMany({
      where: { userId },
      select: { rating: true, body: true, reply: true, createdAt: true, updatedAt: true, course: { select: { title: true } } },
    }),
    prisma.assignmentSubmission.findMany({
      where: { enrollment: { studentId: userId } },
      select: {
        text: true, answers: true, originalName: true, score: true, feedback: true, status: true, submittedAt: true, reviewedAt: true,
        assignment: { select: { title: true, kind: true, course: { select: { title: true } } } },
        enrollment: { select: { learnerKey: true } },
      },
    }),
    prisma.classMessage.findMany({
      where: { authorId: userId },
      take: 5000,
      select: { body: true, kind: true, createdAt: true, session: { select: { title: true, course: { select: { title: true } } } } },
    }),
  ]);
  // Kept apart from the batch above, which is already long: the adult learning plan, lesson ticks and bookings.
  const myEnrollmentIds = (await prisma.courseEnrollment.findMany({ where: { studentId: userId }, select: { id: true } })).map((e) => e.id);
  const [learningPlan, lessonsDone, bookings, availability] = await Promise.all([
    prisma.learningPlan.findUnique({ where: { userId } }),
    prisma.lessonCompletion.findMany({ where: { enrollmentId: { in: myEnrollmentIds } }, select: { lessonId: true, enrollmentId: true, completedAt: true } }),
    prisma.bookingRequest.findMany({
      where: { OR: [{ requestedById: userId }, { teacherId: userId }] },
      select: { courseId: true, startsAt: true, durationMin: true, note: true, status: true, reply: true, createdAt: true },
    }),
    prisma.teacherAvailability.findMany({ where: { teacherId: userId }, select: { weekday: true, startMinute: true, endMinute: true, timezone: true } }),
  ]);
  return { teacherProfile, coursesTaught, enrollments, children, materials, reviews, submissions, classMessages, learningPlan, lessonsDone, bookings, availability };
}

/* ── paid courses (part 3) ───────────────────────────────────── */

/**
 * Checks before sending a buyer to Stripe for a course fee. Returns the
 * course and the learner key the fee will enrol. The same rules as a
 * free enrolment, plus: the course must be paid, and a child needs the
 * parent's consent now, because there is no second chance to ask.
 */
export async function prepareCoursePurchase(
  courseId: string,
  user: { id: string },
  opts: { learner?: unknown; parentConsent?: unknown },
): Promise<{ id: string; slug: string; title: string; teacherId: string; priceCents: number; learnerKey: string }> {
  const c = await prisma.course.findFirst({ where: { OR: [{ id: courseId }, { slug: courseId }] } });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  if (c.priceCents <= 0) throw new EducationError("This course is free. Enrol instead.");
  const key = typeof opts.learner === "string" && opts.learner && opts.learner !== SELF ? opts.learner : SELF;
  const child = key === SELF ? null : await prisma.studentProfile.findFirst({ where: { id: key, parentId: user.id } });
  if (key !== SELF && !child) throw new EducationError("That child's profile isn't there.", 404);
  const existing =
    (await prisma.courseEnrollment.findUnique({
      where: { courseId_studentId_learnerKey: { courseId: c.id, studentId: user.id, learnerKey: key } },
      select: { status: true },
    })) ?? (child ? await removedMarker(c.id, user.id, child.name) : null);
  if (existing?.status === "ACTIVE") throw new EducationError(child ? `${child.name} is already enrolled.` : "You're already enrolled.");
  if (!(await teacherStatus(c.teacherId)).verified) throw new EducationError("This course isn't taking new students.");
  const blocked = enrollBlock(c, user.id, { child }, existing);
  if (blocked) throw new EducationError(blocked, 403);
  // One open payment per place: two checkout pages paid one after the other
  // charged twice for one place. Course checkouts expire after 30 minutes.
  const open = await prisma.donation.count({
    where: {
      purpose: "COURSE_FEE",
      courseId: c.id,
      donorUserId: user.id,
      courseLearnerKey: key,
      status: "PENDING",
      createdAt: { gt: new Date(Date.now() - 31 * 60_000) },
    },
  });
  if (open) {
    throw new EducationError("A payment for this place is already open. Finish it in the other window, or try again in 30 minutes.", 409);
  }
  if (child && opts.parentConsent !== true) {
    throw new EducationError("As their parent or guardian, confirm that you agree to your child joining this course.");
  }
  return { id: c.id, slug: c.slug, title: c.title, teacherId: c.teacherId, priceCents: c.priceCents, learnerKey: key };
}

/**
 * Called once a course fee is paid (from the Stripe webhook, only on
 * the transition to SUCCEEDED). Enrols the learner even if the course
 * filled up meanwhile: someone who has paid gets their place.
 * Idempotent: a second call finds the enrolment already active.
 */
export async function fulfillCoursePurchase(donationId: string): Promise<boolean> {
  const d = await prisma.donation.findUnique({
    where: { id: donationId },
    select: { purpose: true, status: true, courseId: true, courseLearnerKey: true, donorUserId: true, createdAt: true },
  });
  if (!d || d.purpose !== "COURSE_FEE" || d.status !== "SUCCEEDED" || !d.courseId || !d.donorUserId) return false;
  const [course, buyer] = await Promise.all([
    prisma.course.findUnique({ where: { id: d.courseId }, select: { id: true, slug: true, title: true, teacherId: true } }),
    prisma.user.findUnique({ where: { id: d.donorUserId }, select: { displayName: true } }),
  ]);
  if (!course || !buyer) return false;
  const key = d.courseLearnerKey || SELF;
  const child = key === SELF ? null : await prisma.studentProfile.findFirst({ where: { id: key, parentId: d.donorUserId } });
  // Paid, but there is no place to give: the Finance team must refund or enrol
  // by hand (Admin → Donations → Enrol), and the buyer is told.
  const stranded = async (why: string) => {
    await createForAdminsAllowed("finance.donations", {
      type: "SUPPORT_TICKET",
      title: "A paid course place needs your attention",
      message: `${why} "${course.title.slice(0, 60)}", payment ${donationId}. Refund it, or enrol them by hand from Donations.`,
      actionUrl: `/admin/donations?q=${encodeURIComponent(donationId)}`,
    }).catch(() => undefined);
    await createUserNotification({
      userId: d.donorUserId!,
      type: "COURSE_UPDATE",
      title: `We couldn't add the place you paid for in "${course.title.slice(0, 60)}"`,
      body: "Our team has been told and will refund you or sort it out. You don't need to pay again.",
      actionUrl: `/education/courses/${course.slug}`,
    }).catch(() => undefined);
  };
  if (key !== SELF && !child) {
    await stranded("The child's profile was removed before the payment came through for");
    return false;
  }
  // Already enrolled from another payment: keep that one's link, flag this one for a refund.
  const current = await prisma.courseEnrollment.findUnique({
    where: { courseId_studentId_learnerKey: { courseId: course.id, studentId: d.donorUserId, learnerKey: key } },
    select: { status: true, paidDonationId: true },
  });
  if (current?.status === "ACTIVE" && current.paidDonationId && current.paidDonationId !== donationId) {
    await stranded("Paid twice for the same place in");
    return false;
  }
  const name = (child?.name ?? buyer.displayName).slice(0, 120);
  await prisma.courseEnrollment.upsert({
    where: { courseId_studentId_learnerKey: { courseId: course.id, studentId: d.donorUserId, learnerKey: key } },
    create: {
      courseId: course.id,
      studentId: d.donorUserId,
      studentNameSnapshot: name,
      learnerKey: key,
      studentProfileId: child?.id ?? null,
      parentConsentAt: child ? d.createdAt : null,
      paidDonationId: donationId,
    },
    update: {
      status: "ACTIVE",
      enrolledAt: new Date(),
      cancelledAt: null,
      removedReason: null,
      studentNameSnapshot: name,
      parentConsentAt: child ? d.createdAt : null,
      paidDonationId: donationId,
    },
  });
  await recountEnrollment(course.id);
  await createUserNotification({
    userId: d.donorUserId,
    type: "COURSE_UPDATE",
    title: child ? `${child.name} is enrolled in "${course.title.slice(0, 60)}"` : `You're enrolled in "${course.title.slice(0, 60)}"`,
    body: "Your payment went through.",
    actionUrl: `/education/courses/${course.slug}`,
  });
  await createUserNotification({
    userId: course.teacherId,
    type: "COURSE_UPDATE",
    title: child
      ? `${buyer.displayName} bought a place for their child ${child.name} in "${course.title.slice(0, 60)}"`
      : `${buyer.displayName} bought a place in "${course.title.slice(0, 60)}"`,
    actionUrl: `/education/teach/${course.id}`,
  });
  return true;
}

/** A refunded course fee ends the place it paid for. */
/** Marks on a place that a refund or a dispute ended (so a reversal can give it back). */
const PAYMENT_ENDED = { refund: "Payment refunded.", dispute: "Payment disputed with the bank." } as const;

/** A fully refunded or disputed course fee ends the place it paid for; the learner is told. */
export async function courseFeeRefunded(donationId: string, why: keyof typeof PAYMENT_ENDED = "refund"): Promise<void> {
  const rows = await prisma.courseEnrollment.findMany({
    where: { paidDonationId: donationId, status: "ACTIVE" },
    select: { id: true, courseId: true, studentId: true, studentNameSnapshot: true, course: { select: { title: true, slug: true } } },
  });
  for (const r of rows) {
    await prisma.courseEnrollment.update({
      where: { id: r.id },
      data: { status: "CANCELLED", cancelledAt: new Date(), removedReason: PAYMENT_ENDED[why] },
    });
    await recountEnrollment(r.courseId);
    await createUserNotification({
      userId: r.studentId,
      type: "COURSE_UPDATE",
      title: `The place for ${r.studentNameSnapshot} in "${r.course.title.slice(0, 60)}" has ended`,
      body: why === "refund" ? "The payment for it was refunded." : "The payment for it was disputed with the bank.",
      actionUrl: `/education/courses/${r.course.slug}`,
    }).catch(() => undefined);
  }
}

/** A refund that failed, or a dispute that was won: the place comes back. */
export async function courseFeeRestored(donationId: string): Promise<void> {
  const rows = await prisma.courseEnrollment.findMany({
    where: { paidDonationId: donationId, status: "CANCELLED", removedReason: { in: Object.values(PAYMENT_ENDED) } },
    select: { id: true, courseId: true, studentId: true, course: { select: { title: true, slug: true } } },
  });
  for (const r of rows) {
    await prisma.courseEnrollment.update({ where: { id: r.id }, data: { status: "ACTIVE", cancelledAt: null, removedReason: null } });
    await recountEnrollment(r.courseId);
    await createUserNotification({
      userId: r.studentId,
      type: "COURSE_UPDATE",
      title: `Your place in "${r.course.title.slice(0, 60)}" is back`,
      body: "The payment went through after all.",
      actionUrl: `/education/courses/${r.course.slug}`,
    }).catch(() => undefined);
  }
}

/* ── joining a class (part 4) ─────────────────────────────────── */

/**
 * "Join class": checks the learner is enrolled and the class is about
 * to start or running, records attendance once, and returns where to
 * go. A live broadcast wins while it's on air; otherwise the meeting
 * link; otherwise the broadcast page (it may not have started yet).
 */
export async function joinSession(
  courseId: string,
  sessionId: string,
  userId: string,
  learner?: unknown,
  recordingConsent?: unknown,
): Promise<{ url: string; kind: "live" | "meeting" }> {
  const c = await prisma.course.findFirst({ where: { OR: [{ id: courseId }, { slug: courseId }] }, select: { id: true, teacherId: true } });
  if (!c) throw new EducationError("That course isn't there any more.", 404);
  const s = await prisma.courseSession.findFirst({ where: { id: sessionId, courseId: c.id } });
  if (!s) throw new EducationError("That class isn't there any more.", 404);
  const isTeacher = c.teacherId === userId;
  // Classes pause while the teacher's verification isn't active (PDF 6).
  if (!(await teacherStatus(c.teacherId)).verified) {
    throw new EducationError(
      isTeacher
        ? "Your teaching is paused while your teacher verification isn't active. See Settings → Verification."
        : "This course is paused for now. The teacher can't teach until their verification is active again.",
      403,
    );
  }
  let enrollmentId: string | null = null;
  if (!isTeacher) {
    const key = typeof learner === "string" && learner ? learner : SELF;
    // A booked one-to-one class is for its own learner only, whichever learner the caller picked.
    const e = s.enrollmentId
      ? await prisma.courseEnrollment.findFirst({ where: { id: s.enrollmentId, courseId: c.id, studentId: userId }, select: { id: true, status: true } })
      : await prisma.courseEnrollment.findUnique({
          where: { courseId_studentId_learnerKey: { courseId: c.id, studentId: userId, learnerKey: key } },
          select: { id: true, status: true },
        });
    if (s.enrollmentId && !e) throw new EducationError("This one-to-one class is for another learner.", 403);
    if (e?.status !== "ACTIVE") throw new EducationError("Only enrolled students can join this class.", 403);
    enrollmentId = e.id;
    // The teacher removed this learner from this class (lib/classroom): they can't rejoin it.
    await (await import("./classroom")).refuseRemovedJoin(s.id, e.id);
  }
  if (s.status === "CANCELLED") throw new EducationError("This class was cancelled.");
  if (!isTeacher && !joinOpen(s)) {
    throw new EducationError("You can join from 15 minutes before the class starts until 15 minutes after it ends.", 403);
  }
  const stream = s.liveStreamId
    ? await prisma.liveStream.findUnique({ where: { id: s.liveStreamId }, select: { slug: true, status: true } })
    : null;
  const target =
    stream?.status === "LIVE"
      ? { url: `/live/${stream.slug}`, kind: "live" as const }
      : s.meetingUrl
        ? { url: s.meetingUrl, kind: "meeting" as const }
        : stream
          ? { url: `/live/${stream.slug}`, kind: "live" as const }
          : null;
  if (!target) throw new EducationError("The teacher hasn't added a way to join this class yet.");
  // The teacher goes to their broadcast controls, not the audience's view.
  if (isTeacher && stream && stream.status !== "ENDED" && target.kind === "live") return { url: `/live/${stream.slug}/broadcast`, kind: "live" };
  // A recorded class: the learner (or the parent, for a child) agrees first (part 9).
  if (enrollmentId && s.recorded && recordingConsent !== true) {
    throw new EducationError("This class is recorded. Agree to the recording to join.", 409, "RECORDING_CONSENT");
  }
  if (enrollmentId) {
    const consent = s.recorded ? new Date() : null;
    await prisma.courseAttendance.upsert({
      where: { sessionId_enrollmentId: { sessionId: s.id, enrollmentId } },
      create: { sessionId: s.id, enrollmentId, recordingConsentAt: consent, lastSeenAt: new Date() },
      update: consent ? { recordingConsentAt: consent, lastSeenAt: new Date() } : { lastSeenAt: new Date() },
    });
  }
  return target;
}

/** The teacher's attendance list for one class. */
export async function sessionAttendance(courseId: string, sessionId: string, teacherId: string) {
  const { c, s } = await ownSession(courseId, sessionId, teacherId);
  const [rows, enrolled] = await Promise.all([
    prisma.courseAttendance.findMany({
      where: { sessionId: s.id },
      orderBy: { joinedAt: "asc" },
      select: {
        joinedAt: true,
        enrollment: {
          select: {
            id: true,
            studentId: true,
            studentNameSnapshot: true,
            studentProfile: { select: { name: true, birthYear: true } },
            student: { select: { displayName: true } },
          },
        },
      },
    }),
    // A booked one-to-one class is for one learner.
    s.enrollmentId ? Promise.resolve(1) : prisma.courseEnrollment.count({ where: { courseId: c.id, status: "ACTIVE" } }),
  ]);
  const year = new Date().getUTCFullYear();
  return {
    session: { id: s.id, title: s.title, startsAt: s.startsAt.toISOString() },
    enrolled,
    attended: rows.map((r) => {
      const child = r.enrollment.studentProfile;
      return {
        enrollmentId: r.enrollment.id,
        name: child?.name ?? r.enrollment.student?.displayName ?? r.enrollment.studentNameSnapshot,
        childAge: child ? year - child.birthYear : null,
        parent: child ? { id: r.enrollment.studentId, name: r.enrollment.student?.displayName ?? "Parent" } : null,
        joinedAt: r.joinedAt.toISOString(),
      };
    }),
  };
}
