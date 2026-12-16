/**
 * The Cavalry participation and liability policy (PDF 3.2, "clear safety
 * guidelines, liability policies and participation restrictions").
 *
 * The text on /cavalry/policy is a DRAFT for Robert's lawyer. Members
 * accept it once before volunteering on a help request, responding to an
 * incident or going live in a Cavalry category; the date is kept on the
 * account (`users.cavalryPolicyAcceptedAt`). Reading Cavalry, asking for
 * help and reporting an incident never need it: nobody should be stopped
 * from asking for help.
 *
 * If the lawyer's text changes what members agree to, raise
 * POLICY_UPDATED_AT: anyone who accepted before it is asked again.
 */
import { prisma } from "./db";

/** Acceptances older than this are asked again. */
export const POLICY_UPDATED_AT = new Date("2026-12-16T00:00:00Z");

export const POLICY_PATH = "/cavalry/policy";

/** Thrown by the actions that need it; routes answer 428 with code CAVALRY_POLICY. */
export class CavalryPolicyRequired extends Error {
  readonly code = "CAVALRY_POLICY";
  readonly status = 428;
  constructor() {
    super("Before you take part in Cavalry, read and accept the participation and safety policy.");
    this.name = "CavalryPolicyRequired";
  }
}

export async function hasAcceptedCavalryPolicy(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { cavalryPolicyAcceptedAt: true } });
  return !!u?.cavalryPolicyAcceptedAt && u.cavalryPolicyAcceptedAt >= POLICY_UPDATED_AT;
}

export async function requireCavalryPolicy(userId: string): Promise<void> {
  if (!(await hasAcceptedCavalryPolicy(userId))) throw new CavalryPolicyRequired();
}

export async function acceptCavalryPolicy(userId: string): Promise<string> {
  const now = new Date();
  await prisma.user.update({ where: { id: userId }, data: { cavalryPolicyAcceptedAt: now } });
  return now.toISOString();
}

/** The JSON answer for routes: `{ error, code }` with 428. */
export function policyRequiredBody(err: CavalryPolicyRequired) {
  return { error: err.message, code: err.code, policyUrl: POLICY_PATH };
}
