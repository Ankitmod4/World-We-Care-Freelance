/** POST /api/user/confessions/comments/[commentId]/report — { reason, notes? }. */
import { NextRequest } from "next/server";
import { handleConfessionReport } from "@/lib/confession-report-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ commentId: string }> }) {
  const { commentId } = await params;
  return handleConfessionReport(request, "COMMENT", commentId);
}
