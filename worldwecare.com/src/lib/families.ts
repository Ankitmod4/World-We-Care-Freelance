/**
 * Education, part 2: parents and children (docs/features/education.md).
 *
 * World We Care accounts are for adults (terms: 18 or over), so every
 * learner under 18 is a StudentProfile that a parent manages: a first
 * name and a birth year, nothing else. The parent enrols the child,
 * confirms their consent, and is the only person the teacher deals
 * with. There is no way for a teacher to message a child, because a
 * child has no account (question 5.4).
 *
 * Who can join what, by audience:
 *   ADULTS    the member themself
 *   TEENS     children aged 13–17
 *   CHILDREN  children under 13
 *   ALL_AGES  the member or any of their children
 * Ages come from the birth year, so at a birthday boundary either side
 * is accepted.
 */

import type { CourseAudience } from "@prisma/client";
import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { EducationError } from "./teachers";

export const MAX_CHILDREN = 10;
export const SELF = "self";

export interface StudentProfileDto {
  id: string;
  name: string;
  birthYear: number;
  /** "about 9": the youngest and oldest they can be this year. */
  ageMin: number;
  ageMax: number;
  activeEnrollments: number;
}

export function ageRange(birthYear: number, now = new Date()): { min: number; max: number } {
  const y = now.getUTCFullYear();
  return { min: y - birthYear - 1, max: y - birthYear };
}

/** Why a child of this birth year can't join a course for this audience, or null. */
export function childAudienceBlock(audience: CourseAudience, birthYear: number): string | null {
  const { min, max } = ageRange(birthYear);
  switch (audience) {
    case "ADULTS":
      return "This course is for adults.";
    case "TEENS":
      return max >= 13 && min <= 17 ? null : "This course is for teenagers aged 13 to 17.";
    case "CHILDREN":
      return min < 13 ? null : "This course is for children under 13.";
    case "ALL_AGES":
      return null;
  }
}

/** Why the adult member can't join a course for this audience themself, or null. */
export function selfAudienceBlock(audience: CourseAudience): string | null {
  if (audience === "TEENS") return "This course is for teenagers. Enrol one of your children instead.";
  if (audience === "CHILDREN") return "This course is for children. Enrol one of your children instead.";
  return null;
}

export async function listChildren(parentId: string): Promise<StudentProfileDto[]> {
  const rows = await prisma.studentProfile.findMany({
    where: { parentId },
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } },
  });
  return rows.map((r) => {
    const a = ageRange(r.birthYear);
    return { id: r.id, name: r.name, birthYear: r.birthYear, ageMin: a.min, ageMax: a.max, activeEnrollments: r._count.enrollments };
  });
}

function cleanName(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw new EducationError("Give your child's first name or a nickname.");
  if (s.length > 60) throw new EducationError("Keep the name under 60 characters.");
  return s;
}

function cleanBirthYear(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  const y = new Date().getUTCFullYear();
  if (!Number.isInteger(n) || n < y - 18 || n > y - 3) {
    throw new EducationError("Children's profiles are for ages 3 to 17. Adults learn on their own account.");
  }
  return n;
}

export async function addChild(parentId: string, input: { name?: unknown; birthYear?: unknown }): Promise<StudentProfileDto[]> {
  if ((await prisma.studentProfile.count({ where: { parentId } })) >= MAX_CHILDREN) {
    throw new EducationError(`You can add up to ${MAX_CHILDREN} children.`);
  }
  const name = cleanName(input.name);
  if (await containsBannedWord(name)) throw new EducationError("Please choose a different name.");
  await prisma.studentProfile.create({ data: { parentId, name, birthYear: cleanBirthYear(input.birthYear) } });
  return listChildren(parentId);
}

async function ownChild(parentId: string, id: string) {
  const c = await prisma.studentProfile.findUnique({ where: { id } });
  if (!c || c.parentId !== parentId) throw new EducationError("That child's profile isn't there.", 404);
  return c;
}

export async function updateChild(parentId: string, id: string, input: { name?: unknown; birthYear?: unknown }) {
  await ownChild(parentId, id);
  const data: { name?: string; birthYear?: number } = {};
  if (input.name !== undefined) {
    data.name = cleanName(input.name);
    if (await containsBannedWord(data.name)) throw new EducationError("Please choose a different name.");
  }
  if (input.birthYear !== undefined) data.birthYear = cleanBirthYear(input.birthYear);
  await prisma.studentProfile.update({ where: { id }, data });
  // Keep the teacher's roster name in step.
  if (data.name) {
    await prisma.courseEnrollment.updateMany({ where: { studentProfileId: id }, data: { studentNameSnapshot: data.name } });
  }
  return listChildren(parentId);
}

/** Removes the profile and its enrolments; the courses it was in are recounted. */
/** The learner key that remembers a teacher removed a child whose profile was later deleted. */
export function removedMarkerKey(name: string): string {
  return `gone:${name.trim().toLowerCase().replace(/\s+/g, " ")}`.slice(0, 40);
}

export async function removeChild(parentId: string, id: string): Promise<StudentProfileDto[]> {
  await ownChild(parentId, id);
  const courses = await prisma.courseEnrollment.findMany({
    where: { studentProfileId: id, status: "ACTIVE" },
    select: { courseId: true },
  });
  // The child's enrolments and handed-in work go by cascade; the work's files first.
  // (Imported here: course-assignments imports this file through course-access.)
  const { deleteSubmissionFilesFor } = await import("./course-assignments");
  await deleteSubmissionFilesFor({ studentProfileId: id }).catch(() => undefined);
  // A teacher's removal outlives the profile: otherwise deleting the child and
  // adding them again would get round it. Kept as a marker on the parent's
  // account, keyed by the child's name (see removedMarkerKey).
  const child = await prisma.studentProfile.findUnique({ where: { id }, select: { name: true } });
  const removed = await prisma.courseEnrollment.findMany({
    where: { studentProfileId: id, status: "REMOVED" },
    select: { courseId: true, studentNameSnapshot: true, removedReason: true },
  });
  await prisma.studentProfile.delete({ where: { id } });
  for (const r of removed) {
    await prisma.courseEnrollment
      .create({
        data: {
          courseId: r.courseId,
          studentId: parentId,
          learnerKey: removedMarkerKey(child?.name ?? r.studentNameSnapshot),
          studentNameSnapshot: r.studentNameSnapshot,
          status: "REMOVED",
          removedReason: r.removedReason,
          cancelledAt: new Date(),
        },
      })
      .catch(() => undefined); // already marked
  }
  for (const c of courses) {
    const n = await prisma.courseEnrollment.count({ where: { courseId: c.courseId, status: "ACTIVE" } });
    await prisma.course.update({ where: { id: c.courseId }, data: { enrollmentCount: n } }).catch(() => undefined);
  }
  return listChildren(parentId);
}
