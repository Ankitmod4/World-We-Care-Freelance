/** POST /api/user/confessions/[id]/report — { reason, notes? }. See src/lib/confession-reports.ts. */
import { NextRequest } from "next/server";
import { handleConfessionReport } from "@/lib/confession-report-route";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleConfessionReport(request, "CONFESSION", id);
}
