/**
 * What each kind of verification asks for, for the forms.
 *
 * A copy of the keys, types and limits in the website's
 * worldwecare.com/src/lib/verification-kinds.ts (VERIFICATION_CONFIG),
 * which the app can't import. Keep the two the same: the server checks
 * everything again, this only draws the form.
 */
import type { Verification as V } from "@/types/api-types";

export type FieldType = "text" | "textarea" | "number" | "select" | "multiselect" | "boolean" | "url";

export interface FieldConfig {
  key: keyof V.Details & string;
  type: FieldType;
  required?: boolean;
  /** Characters for text, the largest value for numbers. */
  max?: number;
  min?: number;
  options?: readonly string[];
}

export interface KindConfig {
  kind: V.Kind;
  /** People give a date of birth and must be at least this old. null: not asked (organisations). */
  minAge: number | null;
  fields: readonly FieldConfig[];
  /** Always needed, one of each at least (the server's `requiredDocuments` may add more). */
  requiredDocuments: readonly V.DocType[];
  /** Offered in the upload picker, in this order. */
  documentTypes: readonly V.DocType[];
}

export const VERIFICATION_KINDS: readonly V.Kind[] = ["RESPONDER", "TEACHER", "ORGANIZATION"];

const RESPONDER_TRAINING: readonly V.ResponderTraining[] = [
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
];
const RESPONDER_AVAILABILITY: readonly V.ResponderAvailability[] = ["ON_CALL", "WEEKENDS", "OCCASIONAL"];
const ORGANIZATION_TYPES: readonly V.OrganizationType[] = [
  "CHARITY",
  "ANIMAL_RESCUE",
  "ANIMAL_SHELTER",
  "FOOD_BANK",
  "HOMELESS_SUPPORT",
  "COMMUNITY_GROUP",
  "RELIGIOUS",
  "OTHER",
];

export const VERIFICATION_CONFIG: Record<V.Kind, KindConfig> = {
  RESPONDER: {
    kind: "RESPONDER",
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

/** Limits on the four core answers and the document description (src/lib/verifications.ts). */
export const CORE_LIMITS = { legalNameMax: 120, aboutMin: 20, aboutMax: 3000, documentLabelMax: 120 } as const;

/** "responder" → RESPONDER; null for anything else. */
export function kindFromSlug(slug: string | null | undefined): V.Kind | null {
  const s = (slug ?? "").toLowerCase();
  if (s === "responder") return "RESPONDER";
  if (s === "teacher") return "TEACHER";
  if (s === "organization") return "ORGANIZATION";
  return null;
}
