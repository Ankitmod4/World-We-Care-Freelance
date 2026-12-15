/** Shared bits of the Education routes. */
import { NextResponse } from "next/server";
import { EducationError } from "./teachers";
import { publicError } from "./public-error";

export function eduError(err: unknown): NextResponse {
  if (err instanceof EducationError) {
    return NextResponse.json(err.code ? { error: err.message, code: err.code } : { error: err.message }, { status: err.status });
  }
  return NextResponse.json({ error: publicError(err) }, { status: 400 });
}

export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const b = await request.json().catch(() => ({}));
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}
