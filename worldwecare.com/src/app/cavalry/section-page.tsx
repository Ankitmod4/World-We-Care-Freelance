/**
 * The shell shared by /cavalry/rescue and /cavalry/responders: the
 * emergency number's country is picked the same way as on the hub
 * (profile, then `?country=XX`, then Cloudflare's country header).
 */
import { headers } from "next/headers";
import type { CavalrySection } from "@prisma/client";
import { getCurrentUser } from "@/lib/user-auth";
import { getCavalrySectionPage } from "@/lib/cavalry";
import { SiteShell } from "@/components/site/site-shell";
import { SiteHeader } from "@/components/site/site-header";
import { CavalrySectionClient } from "@/components/site/cavalry-section-client";

export async function CavalrySectionPageView({
  section,
  searchParams,
}: {
  section: CavalrySection;
  searchParams: Promise<{ country?: string | string[] }>;
}) {
  const { country } = await searchParams;
  const h = await headers();
  const fromQuery = typeof country === "string" ? country : null;
  const countryHint =
    [fromQuery, h.get("cf-ipcountry")].map((v) => (v ?? "").trim().toUpperCase()).find((v) => /^[A-Z]{2}$/.test(v) && v !== "XX") ??
    null;

  const viewer = await getCurrentUser();
  const page = await getCavalrySectionPage({ section, viewerId: viewer?.id ?? null, countryHint });

  const body = (
    <div className="p-4 sm:p-6 lg:p-8">
      <CavalrySectionClient initial={page} countryHint={countryHint} />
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
