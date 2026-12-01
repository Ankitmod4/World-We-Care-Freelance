/**
 * GET /api/admin/email-logs — every send attempt `sendEmail()` recorded
 * (QUEUED → SENT/FAILED), newest first.
 *
 * Query: status (QUEUED|SENT|FAILED|all), templateSlug (exact), q
 * (substring of the recipient address), page, perPage (5..100, default
 * 25). Any admin role — the rows hold addresses and subjects, never
 * bodies, which matches what the team list and member list already
 * show to every role.
 */
import { NextRequest, NextResponse } from "next/server";
import { EmailStatus, type Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const STATUSES = new Set<string>(Object.values(EmailStatus));

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;

  const sp = request.nextUrl.searchParams;
  const statusRaw = (sp.get("status") ?? "all").toUpperCase();
  const templateSlug = (sp.get("templateSlug") ?? "").trim();
  const q = (sp.get("q") ?? "").trim().slice(0, 200);
  const pageRaw = Number.parseInt(sp.get("page") ?? "1", 10);
  const perPageRaw = Number.parseInt(sp.get("perPage") ?? "25", 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const perPage = Number.isFinite(perPageRaw) ? Math.min(100, Math.max(5, perPageRaw)) : 25;

  const where: Prisma.EmailLogWhereInput = {};
  if (STATUSES.has(statusRaw)) where.status = statusRaw as EmailStatus;
  if (templateSlug) where.templateSlug = templateSlug;
  // MySQL's default collation already compares case-insensitively.
  if (q) where.toEmail = { contains: q };

  const [rows, total, slugRows] = await Promise.all([
    prisma.emailLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      select: {
        id: true,
        templateSlug: true,
        toEmail: true,
        subject: true,
        status: true,
        errorMessage: true,
        sentAt: true,
        createdAt: true,
      },
    }),
    prisma.emailLog.count({ where }),
    // For the template filter chips: every slug that has ever been logged.
    prisma.emailLog.findMany({
      where: { templateSlug: { not: null } },
      distinct: ["templateSlug"],
      select: { templateSlug: true },
      orderBy: { templateSlug: "asc" },
    }),
  ]);

  return NextResponse.json({
    items: rows.map((r) => ({
      id: r.id,
      templateSlug: r.templateSlug,
      toEmail: r.toEmail,
      subject: r.subject,
      status: r.status,
      hasError: !!r.errorMessage,
      sentAt: r.sentAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
    templateSlugs: slugRows.flatMap((s) => (s.templateSlug ? [s.templateSlug] : [])),
  });
}
