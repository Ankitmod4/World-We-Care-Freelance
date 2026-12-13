/**
 * A help request or incident that is gone: removed by a moderator,
 * still waiting for one (and not yours), or a wrong link. The same
 * shape as the site-wide 404, with a way back to the list.
 */
import Link from "next/link";
import { getCurrentUser } from "@/lib/user-auth";
import { getT } from "@/lib/i18n";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export default async function AidRequestNotFound() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  return (
    <div className="flex min-h-dvh flex-col bg-[color:var(--color-surface)]">
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="flex flex-1 outline-none items-center justify-center px-6 py-16">
        <div className="max-w-md text-center">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-[color:var(--color-brand)]">404</p>
          <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.02em]">
            {t("cavalry.req.goneTitle", "This request isn't here any more")}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[color:var(--color-text-muted)]">
            {t("cavalry.req.goneBody", "It may have been taken down, or the link may be wrong.")}
          </p>
          <Link
            href="/cavalry/requests"
            className="mt-7 inline-flex h-11 items-center justify-center rounded-[12px] bg-[color:var(--color-brand)] px-5 text-[15px] font-medium text-[color:var(--color-on-brand)] shadow-[var(--shadow-brand)] hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("cavalry.req.goneBack", "See all requests")}
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
