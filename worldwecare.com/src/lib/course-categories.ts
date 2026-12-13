/**
 * Education subject categories. Admin-managed (education.manage), like
 * live categories: created, renamed, reordered and retired from
 * Admin → Education → Categories. Retiring hides a category from the
 * catalogue and the course form; courses keep it.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { slugify } from "./geography-admin";

export interface PublicCourseCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  /** Published courses in it. */
  courseCount: number;
}

export interface AdminCourseCategory extends PublicCourseCategory {
  sortOrder: number;
  isActive: boolean;
  /** Every course filed under it, any status. */
  totalCourses: number;
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || "category";
  let candidate = root;
  for (let n = 2; ; n++) {
    const clash = await prisma.courseCategory.findFirst({
      where: { slug: candidate, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${root}-${n}`;
  }
}

function cleanColor(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return /^#[0-9a-fA-F]{3}$|^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null;
}

function cleanEmoji(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return v ? (Array.from(v)[0] ?? null) : null;
}

async function publishedCounts(): Promise<Map<string, number>> {
  const rows = await prisma.course.groupBy({
    by: ["categoryId"],
    where: { status: "PUBLISHED", categoryId: { not: null } },
    _count: { _all: true },
  });
  return new Map(rows.filter((r) => r.categoryId).map((r) => [r.categoryId as string, r._count._all]));
}

export async function listPublicCourseCategories(): Promise<PublicCourseCategory[]> {
  const [cats, counts] = await Promise.all([
    prisma.courseCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true, description: true, emoji: true, color: true },
    }),
    publishedCounts(),
  ]);
  return cats.map((c) => ({ ...c, courseCount: counts.get(c.id) ?? 0 }));
}

export async function courseCategoryIdForSlug(slug: string | null | undefined): Promise<string | null> {
  const clean = (slug ?? "").trim().toLowerCase();
  if (!clean) return null;
  const row = await prisma.courseCategory.findFirst({ where: { slug: clean, isActive: true }, select: { id: true } });
  return row?.id ?? null;
}

/** An active category id from a client, or null (no category). Throws on an unknown one. */
export async function validCourseCategoryId(raw: unknown): Promise<string | null> {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") throw new Error("Pick a subject from the list.");
  const row = await prisma.courseCategory.findFirst({ where: { id: raw, isActive: true }, select: { id: true } });
  if (!row) throw new Error("That subject isn't available any more. Pick another.");
  return row.id;
}

export async function listAdminCourseCategories(): Promise<AdminCourseCategory[]> {
  const [cats, counts] = await Promise.all([
    prisma.courseCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { courses: true } } },
    }),
    publishedCounts(),
  ]);
  return cats.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    emoji: c.emoji,
    color: c.color,
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    courseCount: counts.get(c.id) ?? 0,
    totalCourses: c._count.courses,
  }));
}

export interface CourseCategoryInput {
  name?: unknown;
  description?: unknown;
  emoji?: unknown;
  color?: unknown;
  sortOrder?: unknown;
  isActive?: unknown;
}

function cleanName(v: unknown): string {
  const name = typeof v === "string" ? v.trim() : "";
  if (!name) throw new Error("Name is required.");
  if (name.length > 80) throw new Error("Keep the name under 80 characters.");
  return name;
}

export async function createCourseCategory(input: CourseCategoryInput) {
  const name = cleanName(input.name);
  return prisma.courseCategory.create({
    data: {
      name,
      slug: await uniqueSlug(name),
      description: typeof input.description === "string" ? input.description.trim().slice(0, 300) || null : null,
      emoji: cleanEmoji(input.emoji),
      color: cleanColor(input.color),
      sortOrder: typeof input.sortOrder === "number" ? Math.trunc(input.sortOrder) : 0,
      isActive: typeof input.isActive === "boolean" ? input.isActive : true,
    },
  });
}

export async function updateCourseCategory(id: string, input: CourseCategoryInput) {
  const data: Prisma.CourseCategoryUpdateInput = {};
  if (input.name !== undefined) {
    const name = cleanName(input.name);
    const current = await prisma.courseCategory.findUnique({ where: { id }, select: { name: true } });
    if (!current) throw new Error("That category isn't there any more.");
    data.name = name;
    if (current.name !== name) data.slug = await uniqueSlug(name, id);
  }
  if (input.description !== undefined) {
    data.description = typeof input.description === "string" ? input.description.trim().slice(0, 300) || null : null;
  }
  if (input.emoji !== undefined) data.emoji = cleanEmoji(input.emoji);
  if (input.color !== undefined) data.color = cleanColor(input.color);
  if (typeof input.sortOrder === "number") data.sortOrder = Math.trunc(input.sortOrder);
  if (typeof input.isActive === "boolean") data.isActive = input.isActive;
  return prisma.courseCategory.update({ where: { id }, data });
}

/** Refused while courses use it: retire it instead. */
export async function deleteCourseCategory(id: string) {
  const used = await prisma.course.count({ where: { categoryId: id } });
  if (used > 0) {
    throw new Error(`${used} course${used === 1 ? "" : "s"} still use this category. Retire it instead.`);
  }
  await prisma.courseCategory.delete({ where: { id } });
}
