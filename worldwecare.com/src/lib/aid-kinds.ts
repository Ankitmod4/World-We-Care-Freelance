/**
 * The kinds of help request (Rescue) and incident (First Responders),
 * and the other fixed lists of the Cavalry requests module.
 *
 * Keys only. The words people read live in each app as literal t()
 * calls, so the string extractors can find them.
 */

import type { CavalrySection } from "@prisma/client";

export const RESCUE_KINDS = [
  "FOOD",
  "SHELTER",
  "CLOTHING",
  "MEDICAL",
  "ANIMAL",
  "TRANSPORT",
  "SUPPLIES",
  "COMMUNITY",
  /** Vulnerable older people: someone elderly alone, without food, heat or care. */
  "ELDERLY",
  "OTHER",
] as const;

export const INCIDENT_KINDS = [
  "NATURAL_DISASTER",
  "ACCIDENT",
  "FIRE",
  "MEDICAL_EMERGENCY",
  "ANIMAL_EMERGENCY",
  "MISSING_PERSON",
  "RESCUE_OPERATION",
  "COMMUNITY_SAFETY",
  "CRIME",
  "CORRUPTION",
  "PUBLIC_UPDATE",
  "OTHER",
] as const;

export type RescueKind = (typeof RESCUE_KINDS)[number];
export type IncidentKind = (typeof INCIDENT_KINDS)[number];

export function kindsFor(section: CavalrySection): readonly string[] {
  return section === "RESCUE" ? RESCUE_KINDS : INCIDENT_KINDS;
}

export function isKindFor(section: CavalrySection, kind: unknown): kind is string {
  return typeof kind === "string" && kindsFor(section).includes(kind);
}

export const AID_URGENCIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const AID_REPORT_REASONS = ["MISLEADING", "UNSAFE", "PRIVACY", "SPAM", "OTHER"] as const;
export type AidReportReason = (typeof AID_REPORT_REASONS)[number];

export function isAidReportReason(v: unknown): v is AidReportReason {
  return typeof v === "string" && (AID_REPORT_REASONS as readonly string[]).includes(v);
}

/** Limits, shared by the website and the apps through the API. */
export const AID_LIMITS = {
  titleMax: 160,
  bodyMin: 20,
  bodyMax: 5000,
  updateMax: 2000,
  volunteerMessageMax: 500,
  volunteersNeededMax: 500,
  cityMax: 120,
  reportNotesMax: 1000,
} as const;
