import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { SupportError, getMyTicket } from "@/lib/support";
import { SiteShell } from "@/components/site/site-shell";
import { SupportDetailClient } from "@/components/site/support-detail-client";
import type { SupportTicketResponse } from "@/components/site/support-parts";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("support.detail.pageTitle", "Support request"),
  };
}
export const dynamic = "force-dynamic";

/**
 * /support/[id or ref]: one of the member's requests. Signed in only,
 * and only the member's own: anyone else's is a 404. Opening it marks
 * the team's replies read (getMyTicket does that).
 */
export default async function SupportRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/support/${id}`)}`);

  let data: SupportTicketResponse;
  try {
    data = (await getMyTicket(viewer.id, decodeURIComponent(id).slice(0, 64))) as SupportTicketResponse;
  } catch (err) {
    if (err instanceof SupportError && err.status === 404) notFound();
    throw err;
  }

  return (
    <SiteShell viewer={viewer}>
      <div className="mx-auto w-full max-w-[860px] p-4 sm:p-6 lg:p-8">
        <SupportDetailClient initial={data} />
      </div>
    </SiteShell>
  );
}
