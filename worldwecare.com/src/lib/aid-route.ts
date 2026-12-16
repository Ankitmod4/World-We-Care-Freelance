/** Shared bits of the Cavalry request routes. */
import { NextResponse } from "next/server";
import { AidError } from "./aid-requests";
import { publicError } from "./public-error";
import { CavalryPolicyRequired, policyRequiredBody } from "./cavalry-policy";

export function aidError(err: unknown): NextResponse {
  if (err instanceof AidError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof CavalryPolicyRequired) return NextResponse.json(policyRequiredBody(err), { status: err.status });
  return NextResponse.json({ error: publicError(err) }, { status: 400 });
}

export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const b = await request.json().catch(() => ({}));
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}
