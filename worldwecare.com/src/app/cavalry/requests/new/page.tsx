import type { Metadata } from "next";
import { isKindFor } from "@/lib/aid-kinds";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { getCavalryHub } from "@/lib/cavalry";
import { SiteShell } from "@/components/site/site-shell";
import { AidComposerClient } from "@/components/site/aid-composer-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ volunteers?: string | string[] }>;
}): Promise<Metadata> {
  const t = await getT();
  const { volunteers } = await searchParams;
  return {
    title:
      volunteers === "1"
        ? t("cavalry.req.oppTitle", "Post a volunteer opportunity")
        : t("cavalry.req.newPageTitle", "Ask for help or report an incident"),
  };
}
export const dynamic = "force-dynamic";

/**
 * The composer, signed in only (the same as /petitions/new). The
 * member's emergency number comes from the hub, read here so the
 * incident banner is in the first paint rather than arriving late.
 */
export default async function NewAidRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string | string[]; kind?: string | string[]; volunteers?: string | string[] }>;
}) {
  const { section: raw, kind, volunteers } = await searchParams;
  const section = raw === "FIRST_RESPONDERS" ? "FIRST_RESPONDERS" : "RESCUE";
  // From the section pages: a category tile (`kind`) or "Post a
  // volunteer opportunity" (`volunteers=1`) starts the form filled in.
  const initialKind = typeof kind === "string" && isKindFor(section, kind) ? kind : "";
  const volunteerCall = section === "RESCUE" && volunteers === "1";
  const viewer = await getCurrentUser();
  if (!viewer) {
    const back = `/cavalry/requests/new?section=${section}${initialKind ? `&kind=${initialKind}` : ""}${volunteerCall ? "&volunteers=1" : ""}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }

  const hub = await getCavalryHub({ viewerId: viewer.id });

  return (
    <SiteShell viewer={viewer}>
      <div className="p-4 sm:p-6 lg:p-8">
        <AidComposerClient
          section={section}
          emergency={hub.emergency}
          edit={null}
          initialKind={initialKind}
          volunteerCall={volunteerCall}
        />
      </div>
    </SiteShell>
  );
}
