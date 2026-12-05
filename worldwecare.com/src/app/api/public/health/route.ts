/**
 * GET /api/public/health — for an uptime monitor or load balancer.
 * 200 {"ok":true} when the site is up and can reach the database,
 * 503 when it can't. Says nothing else about the server.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}
