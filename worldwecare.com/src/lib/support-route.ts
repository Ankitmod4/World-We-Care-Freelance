/** Shared bits of the support routes. */
import { NextResponse } from "next/server";
import { SupportError } from "./support";
import { publicError } from "./public-error";

export function supportError(err: unknown): NextResponse {
  if (err instanceof SupportError) return NextResponse.json({ error: err.message }, { status: err.status });
  return NextResponse.json({ error: publicError(err) }, { status: 400 });
}

export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  const b = await request.json().catch(() => ({}));
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}
