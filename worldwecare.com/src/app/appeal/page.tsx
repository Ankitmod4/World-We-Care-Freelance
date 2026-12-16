import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal-page";
import { getT } from "@/lib/i18n";
import { AppealClient } from "@/components/site/appeal-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("appeal.pageTitle", "Appeal") };
}
export const dynamic = "force-dynamic";

/** /appeal?t=… : a banned or suspended member's one page (lib/account-appeal). */
export default async function AppealPage({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const t = await getT();
  const { t: token } = await searchParams;
  return (
    <LegalPage title={t("appeal.title", "Appeal a ban or suspension")} updated="December 2026">
      <AppealClient token={typeof token === "string" ? token : ""} />
    </LegalPage>
  );
}
