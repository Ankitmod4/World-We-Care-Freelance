import type { Metadata } from "next";
import { isKindFor } from "@/lib/aid-kinds";
import { getCurrentUser } from "@/lib/user-auth";
import { SiteShell } from "@/components/site/site-shell";
import { SiteHeader } from "@/components/site/site-header";
import { AidListClient, type AidStatusFilter, type AidTab } from "@/components/site/aid-list-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("cavalry.req.pageTitle", "Help requests and incidents"),
  };
}
export const dynamic = "force-dynamic";

/**
 * Rescue help requests and First Responders incident reports.
 *
 * Readable signed out, like the hub: "Mine" and "Volunteering" only
 * appear for a signed-in member.
 */
export default async function AidRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[]; kind?: string | string[]; status?: string | string[] }>;
}) {
  const { section, kind, status } = await searchParams;
  const initialStatus: AidStatusFilter = status === "completed" || status === "closed" ? status : "active";
  const viewer = await getCurrentUser();
  const wanted = typeof section === "string" ? section : "";
  const tab: AidTab =
    wanted === "FIRST_RESPONDERS"
      ? "FIRST_RESPONDERS"
      : viewer && (wanted === "mine" || wanted === "volunteering")
        ? wanted
        : "RESCUE";

  const body = (
    <div className="p-4 sm:p-6 lg:p-8">
      <AidListClient
        initialTab={tab}
        initialKind={typeof kind === "string" && (tab === "RESCUE" || tab === "FIRST_RESPONDERS") && isKindFor(tab, kind) ? kind : ""}
        initialStatus={initialStatus}
        signedIn={!!viewer}
      />
    </div>
  );

  if (!viewer) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main" tabIndex={-1} className="outline-none mx-auto w-full">{body}</main>
      </>
    );
  }
  return <SiteShell viewer={viewer}>{body}</SiteShell>;
}
