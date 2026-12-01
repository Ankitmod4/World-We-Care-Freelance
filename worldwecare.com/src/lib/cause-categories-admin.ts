/**
 * Admin management for campaign and petition categories.
 *
 * Until now these two taxonomies only came from the seed scripts
 * (admin-content.md → "Campaign & Petition categories (no admin
 * management)"). This mirrors the event-category admin in
 * `event-categories.ts`: same fields, same validation, same rules —
 * name ≤ 80, description ≤ 300, a single emoji, a hex colour, and a
 * delete that is refused while items still use the category (retire it
 * with isActive=false instead, which keeps existing items' category).
 */
import { prisma } from "./db";
import { slugify } from "./geography-admin";

export type CauseCategoryKind = "campaign" | "petition";

export interface CauseCategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Campaigns / petitions filed under it (any status). */
  itemCount: number;
}

export interface CauseCategoryInput {
  name: string;
  description?: string | null;
  emoji?: string | null;
  color?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

/** Slugs that would collide with listing routes. */
const RESERVED = new Set(["all", "category", "new", "mine"]);

function cleanColor(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v) return null;
  return /^#[0-9a-fA-F]{3}$|^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null;
}

function cleanEmoji(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return v ? (Array.from(v)[0] ?? null) : null;
}

function cleanName(raw: string): string {
  const name = raw.trim();
  if (!name) throw new Error("Name is required.");
  if (name.length > 80) throw new Error("Keep the name under 80 characters.");
  return name;
}

async function slugTaken(kind: CauseCategoryKind, slug: string, excludeId?: string): Promise<boolean> {
  const where = { slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) };
  const clash =
    kind === "campaign"
      ? await prisma.campaignCategory.findFirst({ where, select: { id: true } })
      : await prisma.petitionCategory.findFirst({ where, select: { id: true } });
  return !!clash;
}

async function uniqueSlug(kind: CauseCategoryKind, base: string, excludeId?: string): Promise<string> {
  const raw = slugify(base) || "category";
  const root = RESERVED.has(raw) ? `${raw}-${kind}s` : raw;
  let candidate = root;
  let n = 1;
  while (await slugTaken(kind, candidate, excludeId)) {
    n += 1;
    candidate = `${root}-${n}`;
  }
  return candidate;
}

export async function listCauseCategories(kind: CauseCategoryKind): Promise<CauseCategoryRow[]> {
  const orderBy = [{ sortOrder: "asc" as const }, { name: "asc" as const }];
  if (kind === "campaign") {
    const rows = await prisma.campaignCategory.findMany({ orderBy, include: { _count: { select: { campaigns: true } } } });
    return rows.map(({ _count, createdAt: _c, updatedAt: _u, ...c }) => ({ ...c, itemCount: _count.campaigns }));
  }
  const rows = await prisma.petitionCategory.findMany({ orderBy, include: { _count: { select: { petitions: true } } } });
  return rows.map(({ _count, createdAt: _c, updatedAt: _u, ...c }) => ({ ...c, itemCount: _count.petitions }));
}

export async function createCauseCategory(kind: CauseCategoryKind, input: CauseCategoryInput) {
  const name = cleanName(input.name);
  const data = {
    name,
    slug: await uniqueSlug(kind, name),
    description: input.description?.trim()?.slice(0, 300) || null,
    emoji: cleanEmoji(input.emoji),
    color: cleanColor(input.color),
    sortOrder: input.sortOrder ?? 0,
    isActive: input.isActive ?? true,
  };
  return kind === "campaign" ? prisma.campaignCategory.create({ data }) : prisma.petitionCategory.create({ data });
}

export async function updateCauseCategory(kind: CauseCategoryKind, id: string, input: Partial<CauseCategoryInput>) {
  const data: {
    name?: string;
    slug?: string;
    description?: string | null;
    emoji?: string | null;
    color?: string | null;
    sortOrder?: number;
    isActive?: boolean;
  } = {};
  if (typeof input.name === "string") {
    const name = cleanName(input.name);
    data.name = name;
    const current =
      kind === "campaign"
        ? await prisma.campaignCategory.findUnique({ where: { id }, select: { name: true } })
        : await prisma.petitionCategory.findUnique({ where: { id }, select: { name: true } });
    if (!current) throw new Error("Category not found.");
    // The slug is part of shareable links, so it only moves when the name changes.
    if (current.name !== name) data.slug = await uniqueSlug(kind, name, id);
  }
  if (input.description !== undefined) data.description = input.description?.trim()?.slice(0, 300) || null;
  if (input.emoji !== undefined) data.emoji = cleanEmoji(input.emoji);
  if (input.color !== undefined) data.color = cleanColor(input.color);
  if (typeof input.sortOrder === "number") data.sortOrder = input.sortOrder;
  if (typeof input.isActive === "boolean") data.isActive = input.isActive;
  return kind === "campaign"
    ? prisma.campaignCategory.update({ where: { id }, data })
    : prisma.petitionCategory.update({ where: { id }, data });
}

/**
 * Delete outright — refused while items still use it, so nothing silently
 * loses its category. Retiring (isActive=false) is the intended path.
 */
export async function deleteCauseCategory(kind: CauseCategoryKind, id: string) {
  const used =
    kind === "campaign"
      ? await prisma.campaign.count({ where: { categoryId: id } })
      : await prisma.petition.count({ where: { categoryId: id } });
  if (used > 0) {
    const noun = kind === "campaign" ? "campaign" : "petition";
    throw new Error(`${used} ${noun}${used === 1 ? "" : "s"} still use this category. Hide it instead, or move them first.`);
  }
  if (kind === "campaign") await prisma.campaignCategory.delete({ where: { id } });
  else await prisma.petitionCategory.delete({ where: { id } });
}
