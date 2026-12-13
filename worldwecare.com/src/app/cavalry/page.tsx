import type { Metadata } from "next";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/user-auth";
import { getCavalryHub } from "@/lib/cavalry";
import { SiteShell } from "@/components/site/site-shell";
import { SiteHeader } from "@/components/site/site-header";
import { CavalryClient } from "@/components/site/cavalry-client";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("cavalry.pageTitle", "Cavalry: Rescue and First Responders"),
  };
}
export const dynamic = "force-dynamic";

/**
 * The Cavalry hub (Rescue and First Responders).
 *
 * Readable signed out, like /live: someone looking for help should see
 * the emergency number before anything asks them to sign in. A signed-in
 * member's profile country picks the number; otherwise `?country=XX`,
 * then the visitor's country as Cloudflare reports it.
 */
export default async function CavalryPage({
  searchParams,
}: {
  searchParams: Promise<{ country?: string | string[] }>;
}) {
  const { country } = await searchParams;
  const h = await headers();
  const fromQuery = typeof country === "string" ? country : null;
  const fromEdge = h.get("cf-ipcountry");
  const countryHint =
    [fromQuery, fromEdge].map((v) => (v ?? "").trim().toUpperCase()).find((v) => /^[A-Z]{2}$/.test(v) && v !== "XX") ??
    null;

  const viewer = await getCurrentUser();
  const hub = await getCavalryHub({ viewerId: viewer?.id ?? null, countryHint });

  const body = (
    <div className="p-4 sm:p-6 lg:p-8">
      <CavalryClient initial={hub} countryHint={countryHint} />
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
