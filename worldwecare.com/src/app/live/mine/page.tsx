import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { SiteShell } from "@/components/site/site-shell";
import { MyStreams } from "@/components/site/live-clients";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("page.live.mine.title", "My streams") };
}
export const dynamic = "force-dynamic";

/** /live/mine — the member's own broadcasts, past ones included (the app has the same screen). */
export default async function MyStreamsPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/live/mine");
  return (
    <SiteShell viewer={viewer}>
      <div className="p-4 sm:p-6 lg:p-8">
        <MyStreams />
      </div>
    </SiteShell>
  );
}
