import type { Metadata } from "next";
import { CavalrySectionPageView } from "../section-page";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("cavalry.rescue.pageTitle", "Rescue · Cavalry") };
}
export const dynamic = "force-dynamic";

/** Rescue (requirement 3.1). Readable signed out, like the hub. */
export default async function RescuePage({ searchParams }: { searchParams: Promise<{ country?: string | string[] }> }) {
  return <CavalrySectionPageView section="RESCUE" searchParams={searchParams} />;
}
