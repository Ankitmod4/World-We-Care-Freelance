/** Turns the Confession Wall's admin errors into responses. */
import { NextResponse } from "next/server";
import { ConfessionAdminError } from "./confessions-admin";
import { publicError } from "./public-error";

export function confessionAdminError(err: unknown): NextResponse {
  if (err instanceof ConfessionAdminError) return NextResponse.json({ error: err.message }, { status: err.status });
  return NextResponse.json({ error: publicError(err) }, { status: 400 });
}

/** "CONFESSION" | "COMMENT", or null. */
export function targetTypeOf(x: unknown): "CONFESSION" | "COMMENT" | null {
  return x === "CONFESSION" || x === "COMMENT" ? x : null;
}
