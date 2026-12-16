/**
 * A group that doesn't exist, is still in review (for anyone but its
 * creator), was turned down, or was taken down. Says so in group terms
 * and points back to the list.
 */
import Link from "next/link";
import { getCurrentUser } from "@/lib/user-auth";
import { getT } from "@/lib/i18n";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

export default async function GroupNotFound() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  return (
    <div className="flex min-h-dvh flex-col bg-[color:var(--color-surface)]">
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="flex flex-1 items-center justify-center px-6 py-16 outline-none">
        <div className="max-w-md text-center">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">{t("groups.notFoundHeading", "This group isn't available")}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[color:var(--color-text-muted)]">
            {t("groups.notFoundBody", "It may still be waiting for review, or it was taken down. Other groups are open to join.")}
          </p>
          <Link
            href="/groups"
            className="mt-7 inline-flex h-11 items-center justify-center rounded-[12px] bg-[color:var(--color-brand)] px-5 text-[15px] font-medium text-[color:var(--color-on-brand)] shadow-[var(--shadow-brand)] hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("groups.browse", "Browse groups")}
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
