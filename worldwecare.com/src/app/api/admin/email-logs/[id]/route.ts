/** GET /api/admin/email-logs/[id] — one send attempt in full. Any admin role. */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const row = await prisma.emailLog.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    item: {
      id: row.id,
      templateSlug: row.templateSlug,
      toEmail: row.toEmail,
      fromEmail: row.fromEmail,
      subject: row.subject,
      status: row.status,
      providerId: row.providerId,
      errorMessage: row.errorMessage,
      sentAt: row.sentAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    },
  });
}
