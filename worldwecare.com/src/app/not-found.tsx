/**
 * Any address that doesn't exist, and any page that calls notFound()
 * (a deleted post, a removed event). Same header and footer as the
 * information pages, so there's always a way on.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/user-auth";
import { getT } from "@/lib/i18n";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("page.notFound.title", "Page not found") };
}

export default async function NotFound() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  return (
    <div className="flex min-h-dvh flex-col bg-[color:var(--color-surface)]">
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="flex flex-1 outline-none items-center justify-center px-6 py-16">
        <div className="max-w-md text-center">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-[color:var(--color-brand)]">404</p>
          <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.02em]">{t("notFound.heading", "We couldn't find that page")}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[color:var(--color-text-muted)]">
            {t("notFound.body", "It may have been removed, or the link may be wrong.")}
          </p>
          <Link
            href="/"
            className="mt-7 inline-flex h-11 items-center justify-center rounded-[12px] bg-[color:var(--color-brand)] px-5 text-[15px] font-medium text-[color:var(--color-on-brand)] shadow-[var(--shadow-brand)] hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("notFound.home", "Go to the home page")}
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
