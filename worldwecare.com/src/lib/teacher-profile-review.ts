/**
 * Teacher profile review (Education).
 *
 * A verified teacher's edits to their public teacher profile go live at
 * once, but the Education team (education.manage) looks at them
 * afterwards. The first unreviewed edit keeps the profile as it was in
 * `previousVersion`; later edits before a review only move `changedAt`,
 * so the team always compares against the last version it saw.
 *
 *   "Looks fine"  → reviewPending off, previousVersion cleared,
 *                   TEACHER_PROFILE_REVIEWED logged.
 *   "Put it back" → previousVersion restored, the teacher told why,
 *                   TEACHER_PROFILE_REVERTED logged.
 *
 * If the teacher edits the profile back to exactly how it was, nothing
 * is left to review and it drops out of the queue.
 */

import { Prisma, type TeacherProfile } from "@prisma/client";
import { prisma } from "./db";
import { createForAdminsAllowed } from "./admin-notifications";
import { createUserNotification } from "./notifications";
import { logAdminAction } from "./admin-action-log";
import { EducationError } from "./teachers";

export const TEACHER_PROFILE_FIELDS = [
  "headline",
  "bio",
  "subjects",
  "languages",
  "timezone",
  "website",
  "qualifications",
  "experienceYears",
] as const;
export type TeacherProfileField = (typeof TEACHER_PROFILE_FIELDS)[number];

/** The public part of a teacher profile, as it is stored. */
export interface TeacherProfileSnapshot {
  headline: string;
  bio: string | null;
  subjects: string | null;
  languages: string | null;
  timezone: string | null;
  website: string | null;
  qualifications: string | null;
  experienceYears: number | null;
}

export interface TeacherProfileChange {
  field: TeacherProfileField;
  before: string | number | null;
  after: string | number | null;
}

/** "Put it back" needs a reason this long; the teacher reads it. */
export const REVERT_REASON_MIN = 5;
const REASON_MAX = 1000;

const FIELD_NAMES: Record<TeacherProfileField, string> = {
  headline: "headline",
  bio: "about",
  subjects: "subjects",
  languages: "languages",
  timezone: "time zone",
  website: "website",
  qualifications: "qualifications",
  experienceYears: "years teaching",
};

export function snapshotOf(p: Partial<Record<TeacherProfileField, unknown>> | null | undefined): TeacherProfileSnapshot {
  const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
  const n = p?.experienceYears;
  return {
    headline: typeof p?.headline === "string" ? p.headline : "",
    bio: s(p?.bio),
    subjects: s(p?.subjects),
    languages: s(p?.languages),
    timezone: s(p?.timezone),
    website: s(p?.website),
    qualifications: s(p?.qualifications),
    experienceYears: typeof n === "number" && Number.isInteger(n) ? n : null,
  };
}

function fromJson(v: Prisma.JsonValue | null | undefined): TeacherProfileSnapshot | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return snapshotOf(v as Record<string, unknown>);
}

export function diffSnapshots(before: TeacherProfileSnapshot, after: TeacherProfileSnapshot): TeacherProfileChange[] {
  return TEACHER_PROFILE_FIELDS.filter((f) => (before[f] ?? null) !== (after[f] ?? null)).map((f) => ({
    field: f,
    before: before[f] ?? null,
    after: after[f] ?? null,
  }));
}

/**
 * Called by saveMyTeacherProfile after the edit is stored. `before` is
 * the row as it was (null on the first save). Only for verified
 * teachers: saveMyTeacherProfile already refuses anyone else.
 */
export async function noteTeacherProfileEdit(userId: string, before: TeacherProfile | null, after: TeacherProfileSnapshot): Promise<void> {
  const was = snapshotOf(before);
  const changes = diffSnapshots(was, after);
  if (!changes.length) return;
  const now = new Date();
  if (before?.reviewPending) {
    const original = fromJson(before.previousVersion);
    // Edited back to what the team last saw: nothing to review.
    if (original && diffSnapshots(original, after).length === 0) {
      await prisma.teacherProfile.update({
        where: { userId },
        data: { reviewPending: false, previousVersion: Prisma.DbNull, changedAt: now },
      });
      return;
    }
    await prisma.teacherProfile.update({ where: { userId }, data: { changedAt: now } });
    return;
  }
  await prisma.teacherProfile.update({
    where: { userId },
    data: { reviewPending: true, previousVersion: was as unknown as Prisma.InputJsonValue, changedAt: now },
  });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  await createForAdminsAllowed("education.manage", {
    type: "COURSE_PENDING",
    title: `Teacher profile changed: ${user?.displayName ?? "a teacher"}`.slice(0, 190),
    message: `Changed: ${changes.map((c) => FIELD_NAMES[c.field]).join(", ")}. It's live; take a look.`,
    actionUrl: `/admin/education/teachers/${userId}`,
  });
}

/* ── admin side (education.manage) ───────────────────────────── */

export interface TeacherProfileChangeItem {
  teacher: { id: string; name: string; email: string; avatarUrl: string | null };
  changedAt: string | null;
  reviewedAt: string | null;
  changes: TeacherProfileChange[];
}

function itemOf(row: TeacherProfile & { user: { id: string; displayName: string; email: string; avatarUrl: string | null } }): TeacherProfileChangeItem {
  const now = snapshotOf(row);
  const before = fromJson(row.previousVersion) ?? snapshotOf(null);
  return {
    teacher: { id: row.user.id, name: row.user.displayName, email: row.user.email, avatarUrl: row.user.avatarUrl },
    changedAt: row.changedAt?.toISOString() ?? null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    changes: row.reviewPending ? diffSnapshots(before, now) : [],
  };
}

const USER = { select: { id: true, displayName: true, email: true, avatarUrl: true } } as const;

export async function teacherProfileChangeCount(): Promise<number> {
  return prisma.teacherProfile.count({ where: { reviewPending: true } });
}

/** The queue: profiles changed since the team last looked, oldest change first. */
export async function listTeacherProfileChanges(q: { page?: number; perPage?: number } = {}) {
  const perPage = Math.min(50, Math.max(1, q.perPage ?? 20));
  const page = Math.max(1, q.page ?? 1);
  const where: Prisma.TeacherProfileWhereInput = { reviewPending: true };
  const [rows, total] = await Promise.all([
    prisma.teacherProfile.findMany({
      where,
      orderBy: [{ changedAt: "asc" }, { userId: "asc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      include: { user: USER },
    }),
    prisma.teacherProfile.count({ where }),
  ]);
  return { total, page, perPage, items: rows.map(itemOf) };
}

/** One teacher's profile for the team: what is live, what changed, and the history. */
export async function getTeacherProfileReview(userId: string) {
  const [row, user, verification, courses, history] = await Promise.all([
    prisma.teacherProfile.findUnique({ where: { userId }, include: { user: USER } }),
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, displayName: true, email: true, avatarUrl: true } }),
    prisma.verificationApplication.findUnique({
      where: { userId_kind: { userId, kind: "TEACHER" } },
      select: { id: true, status: true, decidedAt: true },
    }),
    prisma.course.groupBy({ by: ["status"], where: { teacherId: userId }, _count: { _all: true } }),
    prisma.adminActionLog.findMany({
      where: { targetUserId: userId, action: { in: ["TEACHER_PROFILE_REVIEWED", "TEACHER_PROFILE_REVERTED"] } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, action: true, reason: true, createdAt: true, admin: { select: { displayName: true } } },
    }),
  ]);
  if (!user) throw new EducationError("That member isn't there.", 404);
  const item: TeacherProfileChangeItem = row
    ? itemOf(row)
    : { teacher: { id: user.id, name: user.displayName, email: user.email, avatarUrl: user.avatarUrl }, changedAt: null, reviewedAt: null, changes: [] };
  return {
    ...item,
    reviewPending: !!row?.reviewPending,
    profile: snapshotOf(row),
    verification: verification
      ? { id: verification.id, status: verification.status, decidedAt: verification.decidedAt?.toISOString() ?? null }
      : null,
    courses: Object.fromEntries(courses.map((c) => [c.status, c._count._all])) as Record<string, number>,
    history: history.map((h) => ({
      id: h.id,
      action: h.action as "TEACHER_PROFILE_REVIEWED" | "TEACHER_PROFILE_REVERTED",
      reason: h.reason,
      adminName: h.admin?.displayName ?? "Deleted admin",
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export type TeacherProfileDecision = "approve" | "revert";

/**
 * "Looks fine" or "Put it back". `changedAt` (from the screen) guards
 * against judging a version the teacher has since changed again.
 */
export async function decideTeacherProfile(
  admin: { id: string },
  userId: string,
  input: { decision?: unknown; reason?: unknown; changedAt?: unknown },
) {
  const decision = input.decision;
  if (decision !== "approve" && decision !== "revert") throw new EducationError("Choose “Looks fine” or “Put it back”.");
  const row = await prisma.teacherProfile.findUnique({ where: { userId } });
  if (!row || !row.reviewPending) throw new EducationError("Someone has already looked at this change.", 409);
  if (typeof input.changedAt === "string" && input.changedAt && row.changedAt && row.changedAt.toISOString() !== input.changedAt) {
    throw new EducationError("The teacher changed their profile again. Look at the latest version first.", 409);
  }
  const before = fromJson(row.previousVersion) ?? snapshotOf(null);
  const changes = diffSnapshots(before, snapshotOf(row));
  const fields = changes.map((c) => c.field);
  const now = new Date();
  // Only if nobody (and no new edit) got there first.
  const guard: Prisma.TeacherProfileWhereInput = { userId, reviewPending: true, changedAt: row.changedAt };

  if (decision === "approve") {
    const done = await prisma.teacherProfile.updateMany({
      where: guard,
      data: { reviewPending: false, reviewedAt: now, reviewedById: admin.id, previousVersion: Prisma.DbNull },
    });
    if (!done.count) throw new EducationError("The profile changed while you were looking. Look again.", 409);
    await logAdminAction({ adminId: admin.id, action: "TEACHER_PROFILE_REVIEWED", targetUserId: userId, meta: { fields } });
    return getTeacherProfileReview(userId);
  }

  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, REASON_MAX) : "";
  if (reason.length < REVERT_REASON_MIN) throw new EducationError(`Give a reason (at least ${REVERT_REASON_MIN} characters). The teacher reads it.`);
  const done = await prisma.teacherProfile.updateMany({
    where: guard,
    data: { ...before, reviewPending: false, reviewedAt: now, reviewedById: admin.id, previousVersion: Prisma.DbNull },
  });
  if (!done.count) throw new EducationError("The profile changed while you were looking. Look again.", 409);
  await logAdminAction({
    adminId: admin.id,
    action: "TEACHER_PROFILE_REVERTED",
    targetUserId: userId,
    reason,
    meta: { fields, removed: changes.map((c) => ({ field: c.field, value: c.after })) } as Prisma.InputJsonValue,
    userFacingMessage: "Your teacher profile was put back to its earlier version.",
  });
  await createUserNotification({
    userId,
    type: "COURSE_UPDATE",
    title: "Your teacher profile was put back",
    body: `The Education team put your teacher profile back to how it was before your last changes. ${reason}`,
    actionUrl: "/education/teach/profile",
  });
  return getTeacherProfileReview(userId);
}
