import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { listMyTickets } from "@/lib/support";
import { SiteShell } from "@/components/site/site-shell";
import { SupportListClient } from "@/components/site/support-list-client";
import type { SupportTicketSummary } from "@/components/site/support-parts";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("support.list.pageTitle", "Help & support"),
  };
}
export const dynamic = "force-dynamic";

/**
 * /support: the member's support requests, complaints, payment
 * problems and appeals. Signed in only: every request belongs to an
 * account.
 */
export default async function SupportPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent("/support")}`);

  const tickets = (await listMyTickets(viewer.id)) as SupportTicketSummary[];

  return (
    <SiteShell viewer={viewer}>
      <div className="mx-auto w-full max-w-[860px] p-4 sm:p-6 lg:p-8">
        <SupportListClient initial={tickets} />
      </div>
    </SiteShell>
  );
}
