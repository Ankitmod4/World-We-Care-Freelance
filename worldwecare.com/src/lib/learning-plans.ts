/**
 * Learning plans (docs/features/education.md, part 10).
 *
 *  • A CHILD'S plan lives on their StudentProfile (plan* columns) and is
 *    written by the parent (lib/learning-progress.ts saveLearningPlan).
 *    `planShared` lets the child's teachers read it.
 *  • An ADULT keeps their own plan in LearningPlan (one row per member),
 *    with `shared` doing the same for their teachers.
 *
 * A teacher only ever sees a shared plan of a learner with an ACTIVE
 * place on one of their courses (sharedPlansFor below), never a list of
 * plans across the site.
 */

import { prisma } from "./db";
import { containsBannedWord } from "./banned-words";
import { EducationError } from "./teachers";

export const PLAN_LIMITS = { goalsMax: 3000, subjectsMax: 300, notesMax: 3000, hoursMin: 1, hoursMax: 60 } as const;

export interface PlanDto {
  goals: string | null;
  subjects: string | null;
  hoursPerWeek: number | null;
  notes: string | null;
  /** The learner's teachers may read it. */
  shared: boolean;
  updatedAt: string | null;
}

export interface PlanInput {
  goals?: unknown;
  subjects?: unknown;
  hoursPerWeek?: unknown;
  notes?: unknown;
  shared?: unknown;
}

function planText(v: unknown, field: string, max: number): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new EducationError(`${field} must be text.`);
  const s = v.trim();
  if (s.length > max) throw new EducationError(`Keep the ${field.toLowerCase()} under ${max} characters.`);
  return s || null;
}

function planHours(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < PLAN_LIMITS.hoursMin || n > PLAN_LIMITS.hoursMax) {
    throw new EducationError(`Hours a week go from ${PLAN_LIMITS.hoursMin} to ${PLAN_LIMITS.hoursMax}.`);
  }
  return n;
}

/** The plan's fields, checked. Throws EducationError with a sentence to show. */
export async function cleanPlan(input: PlanInput) {
  const goals = planText(input.goals, "Goals", PLAN_LIMITS.goalsMax);
  const subjects = planText(input.subjects, "Subjects", PLAN_LIMITS.subjectsMax);
  const notes = planText(input.notes, "Notes", PLAN_LIMITS.notesMax);
  const hoursPerWeek = planHours(input.hoursPerWeek);
  for (const t of [goals, subjects, notes]) if (t && (await containsBannedWord(t))) throw new EducationError("Please reword the plan.");
  return { goals, subjects, hoursPerWeek, notes };
}

/* ── an adult's own plan ───────────────────────────────────────── */

const EMPTY: PlanDto = { goals: null, subjects: null, hoursPerWeek: null, notes: null, shared: false, updatedAt: null };

export async function getMyPlan(userId: string): Promise<PlanDto> {
  const p = await prisma.learningPlan.findUnique({ where: { userId } });
  if (!p) return { ...EMPTY };
  return {
    goals: p.goals,
    subjects: p.subjects,
    hoursPerWeek: p.hoursPerWeek,
    notes: p.notes,
    shared: p.shared,
    updatedAt: p.updatedAt.toISOString(),
  };
}

/**
 * Save the member's plan. Every field is replaced (send what the form
 * shows); `shared` is left as it was when it isn't a boolean, so a
 * "Let my teachers see it" switch can be flipped on its own.
 */
export async function saveMyPlan(userId: string, input: PlanInput): Promise<PlanDto> {
  const onlyShared = typeof input.shared === "boolean" && ["goals", "subjects", "hoursPerWeek", "notes"].every((k) => !(k in input));
  if (onlyShared) {
    await prisma.learningPlan.upsert({
      where: { userId },
      create: { userId, shared: input.shared as boolean },
      update: { shared: input.shared as boolean },
    });
    return getMyPlan(userId);
  }
  const fields = await cleanPlan(input);
  const shared = typeof input.shared === "boolean" ? input.shared : undefined;
  await prisma.learningPlan.upsert({
    where: { userId },
    create: { userId, ...fields, shared: shared ?? false },
    update: { ...fields, ...(shared === undefined ? {} : { shared }) },
  });
  return getMyPlan(userId);
}

/** Account deletion: the plan goes with the member (no foreign key holds it). */
export async function deleteMyPlan(userId: string): Promise<void> {
  await prisma.learningPlan.deleteMany({ where: { userId } });
}

/* ── what a teacher may read ──────────────────────────────────── */

export interface SharedPlan {
  goals: string | null;
  subjects: string | null;
  hoursPerWeek: number | null;
  notes: string | null;
  updatedAt: string | null;
}

const hasAny = (p: { goals: string | null; subjects: string | null; hoursPerWeek: number | null; notes: string | null }) =>
  !!(p.goals || p.subjects || p.hoursPerWeek || p.notes);

/**
 * The shared plans of these enrolments, keyed by enrolment id. Only
 * call it with enrolments the caller already proved are on the
 * teacher's course. A plan that isn't shared, or is empty, is absent.
 */
export async function sharedPlansFor(
  enrollments: Array<{ id: string; studentId: string; studentProfileId: string | null }>,
): Promise<Map<string, SharedPlan>> {
  const out = new Map<string, SharedPlan>();
  if (!enrollments.length) return out;
  const childIds = [...new Set(enrollments.map((e) => e.studentProfileId).filter((x): x is string => !!x))];
  const adultIds = [...new Set(enrollments.filter((e) => !e.studentProfileId).map((e) => e.studentId))];
  const [children, adults] = await Promise.all([
    childIds.length
      ? prisma.studentProfile.findMany({
          where: { id: { in: childIds }, planShared: true },
          select: { id: true, planGoals: true, planSubjects: true, planHoursPerWeek: true, planNotes: true, planUpdatedAt: true },
        })
      : [],
    adultIds.length ? prisma.learningPlan.findMany({ where: { userId: { in: adultIds }, shared: true } }) : [],
  ]);
  const childBy = new Map(
    children.map((c) => [
      c.id,
      { goals: c.planGoals, subjects: c.planSubjects, hoursPerWeek: c.planHoursPerWeek, notes: c.planNotes, updatedAt: c.planUpdatedAt?.toISOString() ?? null },
    ]),
  );
  const adultBy = new Map(
    adults.map((a) => [a.userId, { goals: a.goals, subjects: a.subjects, hoursPerWeek: a.hoursPerWeek, notes: a.notes, updatedAt: a.updatedAt.toISOString() }]),
  );
  for (const e of enrollments) {
    const p = e.studentProfileId ? childBy.get(e.studentProfileId) : adultBy.get(e.studentId);
    if (p && hasAny(p)) out.set(e.id, p);
  }
  return out;
}
