/**
 * Teachers: members with an approved TEACHER verification (module 2).
 *
 * Only verified teachers can create courses, and only those who said
 * they will work with children (and so sent a background check, see
 * requiredDocumentsFor) can teach courses for children or teenagers.
 * If a verification is suspended, the teacher's courses drop out of the
 * catalogue at once: every public query filters on it.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { getMasker } from "./banned-words";

export class EducationError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "EducationError";
  }
}

/** Prisma filter: the user is an active, verified teacher. */
export const VERIFIED_TEACHER: Prisma.UserWhereInput = {
  isActive: true,
  bannedAt: null,
  verifications: { some: { kind: "TEACHER", status: "APPROVED" } },
};

export interface TeacherStatus {
  verified: boolean;
  /** Approved to teach children and teenagers (background check). */
  worksWithChildren: boolean;
}

export async function teacherStatus(userId: string): Promise<TeacherStatus> {
  const app = await prisma.verificationApplication.findUnique({
    where: { userId_kind: { userId, kind: "TEACHER" } },
    select: { status: true, details: true },
  });
  const verified = app?.status === "APPROVED";
  const d = (app?.details && typeof app.details === "object" ? app.details : {}) as Record<string, unknown>;
  return { verified, worksWithChildren: verified && d.worksWithChildren === true };
}

export async function requireTeacher(userId: string): Promise<TeacherStatus> {
  const s = await teacherStatus(userId);
  if (!s.verified) {
    throw new EducationError("Only verified teachers can do that. Apply under Settings → Verification.", 403);
  }
  return s;
}

/** Valid IANA time zone, or null. */
export function cleanTimezone(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 64) return null;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: raw.trim() });
    return raw.trim();
  } catch {
    return null;
  }
}

/* ── profiles ─────────────────────────────────────────────────── */

export interface TeacherProfileDto {
  userId: string;
  name: string;
  avatarUrl: string | null;
  headline: string;
  bio: string | null;
  subjects: string | null;
  languages: string | null;
  timezone: string | null;
  website: string | null;
  country: { name: string; code: string; emojiFlag: string | null } | null;
  worksWithChildren: boolean;
  publishedCourses: number;
  studentCount: number;
}

function safeUrl(v: string | null): string | null {
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

async function shapeTeachers(userIds: string[]): Promise<TeacherProfileDto[]> {
  if (!userIds.length) return [];
  const [users, apps, courseCounts, mask] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: userIds }, ...VERIFIED_TEACHER },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        teacherProfile: true,
        countryId: true,
      },
    }),
    prisma.verificationApplication.findMany({
      where: { userId: { in: userIds }, kind: "TEACHER", status: "APPROVED" },
      select: { userId: true, details: true },
    }),
    prisma.course.groupBy({
      by: ["teacherId"],
      where: { teacherId: { in: userIds }, status: "PUBLISHED" },
      _count: { _all: true },
      _sum: { enrollmentCount: true },
    }),
    getMasker(),
  ]);
  const countryIds = [...new Set(users.map((u) => u.countryId).filter((v): v is string => !!v))];
  const countries = countryIds.length
    ? await prisma.country.findMany({ where: { id: { in: countryIds } }, select: { id: true, name: true, code: true, emojiFlag: true } })
    : [];
  const countryById = new Map(countries.map((c) => [c.id, { name: c.name, code: c.code, emojiFlag: c.emojiFlag }]));
  const childrenOk = new Map(
    apps.map((a) => [a.userId, !!(a.details && typeof a.details === "object" && (a.details as Record<string, unknown>).worksWithChildren === true)]),
  );
  const counts = new Map(courseCounts.map((c) => [c.teacherId, c]));
  const byId = new Map(
    users.map((u) => {
      const p = u.teacherProfile;
      const c = counts.get(u.id);
      return [
        u.id,
        {
          userId: u.id,
          name: u.displayName,
          avatarUrl: u.avatarUrl,
          headline: mask(p?.headline ?? ""),
          bio: p?.bio ? mask(p.bio) : null,
          subjects: p?.subjects ? mask(p.subjects) : null,
          languages: p?.languages ?? null,
          timezone: p?.timezone ?? null,
          website: safeUrl(p?.website ?? null),
          country: u.countryId ? (countryById.get(u.countryId) ?? null) : null,
          worksWithChildren: childrenOk.get(u.id) ?? false,
          publishedCourses: c?._count._all ?? 0,
          studentCount: c?._sum.enrollmentCount ?? 0,
        } satisfies TeacherProfileDto,
      ];
    }),
  );
  return userIds.map((id) => byId.get(id)).filter((x): x is TeacherProfileDto => !!x);
}

export async function getTeacherProfile(userId: string): Promise<TeacherProfileDto | null> {
  return (await shapeTeachers([userId]))[0] ?? null;
}

/** The teachers directory: verified teachers, those with published courses first. */
export async function listTeachers(opts: { q?: string | null; cursor?: string | null; take?: number }) {
  const take = Math.min(50, Math.max(1, opts.take ?? 24));
  const offset = opts.cursor && /^o:\d{1,6}$/.test(opts.cursor) ? Number(opts.cursor.slice(2)) : 0;
  const q = opts.q?.trim().slice(0, 100);
  const rows = await prisma.user.findMany({
    where: {
      ...VERIFIED_TEACHER,
      ...(q
        ? {
            OR: [
              { displayName: { contains: q } },
              { teacherProfile: { is: { headline: { contains: q } } } },
              { teacherProfile: { is: { subjects: { contains: q } } } },
            ],
          }
        : {}),
    },
    orderBy: [{ coursesTaught: { _count: "desc" } }, { displayName: "asc" }],
    skip: offset,
    take: take + 1,
    select: { id: true },
  });
  const items = await shapeTeachers(rows.slice(0, take).map((r) => r.id));
  return { items, nextCursor: rows.length > take ? `o:${offset + take}` : null };
}

export interface TeacherProfileInput {
  headline?: unknown;
  bio?: unknown;
  subjects?: unknown;
  languages?: unknown;
  timezone?: unknown;
  website?: unknown;
}

function str(v: unknown, field: string, max: number): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new EducationError(`${field} must be text.`);
  const s = v.trim();
  if (s.length > max) throw new EducationError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s || null;
}

/** The teacher's own profile, for editing (unmasked). */
export async function getMyTeacherProfile(userId: string) {
  const [status, p] = await Promise.all([
    teacherStatus(userId),
    prisma.teacherProfile.findUnique({ where: { userId } }),
  ]);
  return {
    ...status,
    profile: {
      headline: p?.headline ?? "",
      bio: p?.bio ?? null,
      subjects: p?.subjects ?? null,
      languages: p?.languages ?? null,
      timezone: p?.timezone ?? null,
      website: p?.website ?? null,
    },
  };
}

export async function saveMyTeacherProfile(userId: string, input: TeacherProfileInput) {
  await requireTeacher(userId);
  const website = str(input.website, "Website", 300);
  if (website && !safeUrl(website)) throw new EducationError("The website must start with http:// or https://.");
  const timezone = input.timezone === undefined || input.timezone === null || input.timezone === "" ? null : cleanTimezone(input.timezone);
  if (input.timezone && !timezone) throw new EducationError("Pick a time zone from the list.");
  const data = {
    headline: str(input.headline, "Headline", 160) ?? "",
    bio: str(input.bio, "About you", 3000),
    subjects: str(input.subjects, "Subjects", 300),
    languages: str(input.languages, "Languages", 200),
    timezone,
    website,
  };
  await prisma.teacherProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return getMyTeacherProfile(userId);
}
