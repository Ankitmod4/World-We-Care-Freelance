import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getAidRequest } from "@/lib/aid-requests";
import { SiteShell } from "@/components/site/site-shell";
import { SiteHeader } from "@/components/site/site-header";
import { AidDetailClient } from "@/components/site/aid-detail-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("cavalry.req.detailPageTitle", "Help request"),
  };
}
export const dynamic = "force-dynamic";

/**
 * One help request or incident: where AID_UPDATE notifications point.
 *
 * Public, the same rule as GET /api/user/cavalry/requests/[id]: a held
 * one is its author's only and a removed one is nobody's, and both are
 * a 404 rather than a 403, which would confirm that it exists.
 */
export default async function AidRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  const item = await getAidRequest(id, viewer?.id ?? null);
  if (!item) notFound();

  const body = (
    <div className="p-4 sm:p-6 lg:p-8">
      <AidDetailClient item={item} signedIn={!!viewer} />
    </div>
  );

  if (!viewer) {
    return (
      <>
        <SiteHeader user={null} />
        <main id="main" tabIndex={-1} className="outline-none mx-auto w-full max-w-[860px]">{body}</main>
      </>
    );
  }
  return <SiteShell viewer={viewer}>{body}</SiteShell>;
}
