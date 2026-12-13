import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getAidRequest } from "@/lib/aid-requests";
import { SiteShell } from "@/components/site/site-shell";
import { AidComposerClient } from "@/components/site/aid-composer-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("cavalry.req.editPageTitle", "Edit request"),
  };
}
export const dynamic = "force-dynamic";

/** Only the author, and only while `me.canEdit` says so; anyone else goes back to the request. */
export default async function EditAidRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(`/cavalry/requests/${id}/edit`)}`);

  const item = await getAidRequest(id, viewer.id);
  if (!item) notFound();
  if (!item.me.canEdit) redirect(`/cavalry/requests/${encodeURIComponent(id)}`);

  return (
    <SiteShell viewer={viewer}>
      <div className="p-4 sm:p-6 lg:p-8">
        <AidComposerClient section={item.section} emergency={item.emergency} edit={item} />
      </div>
    </SiteShell>
  );
}
