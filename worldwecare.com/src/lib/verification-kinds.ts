/**
 * What each kind of verification asks for.
 *
 * Three kinds share one flow (src/lib/verifications.ts):
 *   RESPONDER     — first responders (requirement 3.2)
 *   TEACHER       — teachers and mentors (4.3, 6)
 *   ORGANIZATION  — rescue and charity organisations (3.1)
 *
 * Every application has the same four core answers (legal name, date
 * of birth, country, about). Each kind adds its own `fields`, kept in
 * the application's `details` JSON, and its own list of documents.
 *
 * Only keys, types and limits live here; the words people read are on
 * the website (src/lib/verification-labels.ts) and in the app
 * (Mobile/src/features/verification/labels.ts), as literal t() calls,
 * so the string extractors can find them.
 *
 * What counts as enough proof is Robert's call (questions 3.4, 5.1 and
 * 5.2). Change it here: the forms, the checks and the admin screens all
 * follow this file.
 */

import type { AdminPermission } from "./admin-permissions";

export const VERIFICATION_KINDS = ["RESPONDER", "TEACHER", "ORGANIZATION"] as const;
export type VerificationKindKey = (typeof VERIFICATION_KINDS)[number];

export const VERIFICATION_DOC_TYPES = [
  "ID",
  "QUALIFICATION",
  "EXPERIENCE",
  "BACKGROUND_CHECK",
  "ORGANIZATION_PROOF",
  /** A first responder's proof they belong to the organisation they named. */
  "AFFILIATION_PROOF",
  "OTHER",
] as const;
export type VerificationDocTypeKey = (typeof VERIFICATION_DOC_TYPES)[number];

export type VerificationFieldType = "text" | "textarea" | "number" | "select" | "multiselect" | "boolean" | "url";

export interface VerificationField {
  key: string;
  type: VerificationFieldType;
  required?: boolean;
  /** Characters for text, the largest value for numbers. */
  max?: number;
  min?: number;
  options?: readonly string[];
}

export interface VerificationKindConfig {
  kind: VerificationKindKey;
  /** The admin permission that reviews this kind. */
  permission: AdminPermission;
  /** People must give a date of birth and be at least this old. Organisations don't. */
  minAge: number | null;
  fields: readonly VerificationField[];
  /** Documents every application of this kind needs, one of each at least. */
  requiredDocuments: readonly VerificationDocTypeKey[];
  /** Which documents to offer in the upload picker, in order. */
  documentTypes: readonly VerificationDocTypeKey[];
}

export const RESPONDER_TRAINING = [
  "PARAMEDIC",
  "EMT",
  "FIREFIGHTER",
  "NURSE",
  "DOCTOR",
  "MILITARY",
  "VETERAN",
  "POLICE",
  "SEARCH_AND_RESCUE",
  "FIRST_AID",
  "ANIMAL_RESCUE",
  "DISASTER_RELIEF",
  "OTHER",
] as const;

export const RESPONDER_AVAILABILITY = ["ON_CALL", "WEEKENDS", "OCCASIONAL"] as const;

export const ORGANIZATION_TYPES = [
  "CHARITY",
  "ANIMAL_RESCUE",
  "ANIMAL_SHELTER",
  "FOOD_BANK",
  "HOMELESS_SUPPORT",
  "COMMUNITY_GROUP",
  "RELIGIOUS",
  "OTHER",
] as const;

export const VERIFICATION_CONFIG: Record<VerificationKindKey, VerificationKindConfig> = {
  RESPONDER: {
    kind: "RESPONDER",
    permission: "responders.manage",
    minAge: 18,
    fields: [
      { key: "training", type: "multiselect", required: true, options: RESPONDER_TRAINING },
      { key: "yearsExperience", type: "number", required: true, min: 0, max: 70 },
      { key: "organization", type: "text", max: 160 },
      { key: "skills", type: "textarea", max: 1500 },
      { key: "availability", type: "select", required: true, options: RESPONDER_AVAILABILITY },
    ],
    requiredDocuments: ["ID", "QUALIFICATION"],
    documentTypes: ["ID", "QUALIFICATION", "EXPERIENCE", "AFFILIATION_PROOF", "OTHER"],
  },
  TEACHER: {
    kind: "TEACHER",
    permission: "education.manage",
    minAge: 18,
    fields: [
      { key: "subjects", type: "text", required: true, max: 300 },
      { key: "teachingLanguages", type: "text", required: true, max: 200 },
      { key: "qualifications", type: "textarea", required: true, max: 2000 },
      { key: "yearsExperience", type: "number", required: true, min: 0, max: 70 },
      { key: "worksWithChildren", type: "boolean" },
      { key: "introVideoUrl", type: "url", max: 500 },
    ],
    requiredDocuments: ["ID", "QUALIFICATION"],
    documentTypes: ["ID", "QUALIFICATION", "EXPERIENCE", "BACKGROUND_CHECK", "OTHER"],
  },
  ORGANIZATION: {
    kind: "ORGANIZATION",
    permission: "rescue.manage",
    minAge: null,
    fields: [
      { key: "orgName", type: "text", required: true, max: 160 },
      { key: "orgType", type: "select", required: true, options: ORGANIZATION_TYPES },
      { key: "registrationNumber", type: "text", max: 80 },
      { key: "website", type: "url", max: 300 },
      { key: "contactRole", type: "text", required: true, max: 120 },
    ],
    requiredDocuments: ["ORGANIZATION_PROOF", "ID"],
    documentTypes: ["ORGANIZATION_PROOF", "ID", "EXPERIENCE", "OTHER"],
  },
};

/**
 * The documents this application needs, given its answers. Teachers who
 * will work with children also need a background check (requirement 6:
 * "additional safeguarding checks").
 */
export function requiredDocumentsFor(kind: VerificationKindKey, details: Record<string, unknown> | null): VerificationDocTypeKey[] {
  const base = [...VERIFICATION_CONFIG[kind].requiredDocuments];
  if (kind === "TEACHER" && details?.worksWithChildren === true) base.push("BACKGROUND_CHECK");
  return base;
}

export function isVerificationKind(v: unknown): v is VerificationKindKey {
  return typeof v === "string" && (VERIFICATION_KINDS as readonly string[]).includes(v);
}

export function isVerificationDocType(v: unknown): v is VerificationDocTypeKey {
  return typeof v === "string" && (VERIFICATION_DOC_TYPES as readonly string[]).includes(v);
}

/** "first responder", for notifications and emails (English; the bell isn't translated server-side). */
export const KIND_NOUN: Record<VerificationKindKey, string> = {
  RESPONDER: "first responder",
  TEACHER: "teacher",
  ORGANIZATION: "rescue organisation",
};

/** URL segment ↔ kind: /settings/verification/responder. */
export const KIND_SLUG: Record<VerificationKindKey, string> = {
  RESPONDER: "responder",
  TEACHER: "teacher",
  ORGANIZATION: "organization",
};

export function kindFromSlug(slug: string): VerificationKindKey | null {
  const hit = VERIFICATION_KINDS.find((k) => KIND_SLUG[k] === slug.toLowerCase() || k === slug.toUpperCase());
  return hit ?? null;
}

/**
 * Check and tidy a kind's answers. Unknown keys are dropped; values of
 * the wrong type become an error. Missing required answers are NOT an
 * error here (a draft can be half done): `missingFields` reports them.
 */
export function cleanDetails(
  kind: VerificationKindKey,
  raw: unknown,
): { ok: true; details: Record<string, unknown> } | { ok: false; error: string } {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Record<string, unknown> = {};
  for (const f of VERIFICATION_CONFIG[kind].fields) {
    const v = src[f.key];
    if (v === undefined || v === null || v === "") continue;
    switch (f.type) {
      case "text":
      case "textarea": {
        if (typeof v !== "string") return { ok: false, error: `"${f.key}" must be text.` };
        const t = v.trim();
        if (f.max && t.length > f.max) return { ok: false, error: `"${f.key}" can be at most ${f.max} characters.` };
        if (t) out[f.key] = t;
        break;
      }
      case "url": {
        if (typeof v !== "string") return { ok: false, error: `"${f.key}" must be a link.` };
        const t = v.trim();
        if (!t) break;
        if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(t) || (f.max && t.length > f.max)) {
          return { ok: false, error: "Links must start with https:// (or http://)." };
        }
        out[f.key] = t;
        break;
      }
      case "number": {
        const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.trim()) : NaN;
        if (!Number.isFinite(n) || !Number.isInteger(n)) return { ok: false, error: `"${f.key}" must be a whole number.` };
        if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) {
          return { ok: false, error: `"${f.key}" must be between ${f.min ?? 0} and ${f.max}.` };
        }
        out[f.key] = n;
        break;
      }
      case "boolean":
        if (typeof v !== "boolean") return { ok: false, error: `"${f.key}" must be yes or no.` };
        out[f.key] = v;
        break;
      case "select":
        if (typeof v !== "string" || !f.options?.includes(v)) return { ok: false, error: `Pick one of the options for "${f.key}".` };
        out[f.key] = v;
        break;
      case "multiselect": {
        if (!Array.isArray(v)) return { ok: false, error: `"${f.key}" must be a list.` };
        if (!v.every((x) => typeof x === "string" && !!f.options?.includes(x))) {
          return { ok: false, error: `Pick from the options for "${f.key}".` };
        }
        const picked = [...new Set(v as string[])];
        if (picked.length) out[f.key] = picked;
        break;
      }
    }
  }
  return { ok: true, details: out };
}

/** Required answers still empty, by key. */
export function missingFields(kind: VerificationKindKey, details: Record<string, unknown> | null): string[] {
  const d = details ?? {};
  return VERIFICATION_CONFIG[kind].fields
    .filter((f) => f.required)
    .filter((f) => {
      const v = d[f.key];
      return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
    })
    .map((f) => f.key);
}
