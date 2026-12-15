import type { Metadata } from "next";
import { CavalrySectionPageView } from "../section-page";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("cavalry.responders.pageTitle", "First Responders · Cavalry") };
}
export const dynamic = "force-dynamic";

/** First Responders (requirement 3.2). Readable signed out, like the hub. */
export default async function RespondersPage({ searchParams }: { searchParams: Promise<{ country?: string | string[] }> }) {
  return <CavalrySectionPageView section="FIRST_RESPONDERS" searchParams={searchParams} />;
}
