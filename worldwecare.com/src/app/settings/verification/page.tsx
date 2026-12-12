/**
 * /settings/verification — one card per kind of verification (first
 * responder, teacher, rescue organisation): where the member stands and
 * a way into the application.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/user-auth";
import { SiteShell } from "@/components/site/site-shell";
import { getT } from "@/lib/i18n";
import { listMyVerifications } from "@/lib/verifications";
import { KIND_SLUG } from "@/lib/verification-kinds";
import { verificationLabels } from "@/lib/verification-labels";
import { StatusPill } from "./status-pill";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("verify.pageTitle", "Verification") };
}
export const dynamic = "force-dynamic";

export default async function VerificationPage() {
  const viewer = await getCurrentUser();
  if (!viewer) redirect("/login?next=/settings/verification");
  const t = await getT();
  const L = verificationLabels(t);
  const items = await listMyVerifications(viewer.id);

  return (
    <SiteShell viewer={viewer} hideRightRail>
      <div className="mx-auto max-w-[660px] space-y-4 pb-8">
        <header>
          <Link
            href="/settings"
            className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
          >
            ← {t("menu.settings", "Settings")}
          </Link>
          <h1 className="mt-2 text-[27px] font-semibold leading-tight tracking-[-0.025em] sm:text-[30px]">
            {L.common.title}
          </h1>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
            {L.common.intro}
          </p>
        </header>

        {items.map((it) => {
          const status = it.status ?? "NONE";
          const action =
            status === "NONE"
              ? L.common.start
              : status === "DRAFT" || status === "NEEDS_INFO" || status === "REJECTED"
                ? L.common.continue
                : L.common.view;
          return (
            <section
              key={it.kind}
              className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-5 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15.5px] font-semibold leading-tight tracking-[-0.015em]">
                      {L.kinds[it.kind].title}
                    </h2>
                    <StatusPill status={status} label={L.statuses[status].label} />
                  </div>
                  <p className="mt-1.5 max-w-[60ch] text-[12.5px] leading-relaxed text-[color:var(--color-text-muted)]">
                    {L.kinds[it.kind].blurb}
                  </p>
                </div>
                <Link
                  href={`/settings/verification/${KIND_SLUG[it.kind]}`}
                  className={`inline-flex h-8 shrink-0 items-center justify-center rounded-[10px] px-3 text-[13px] font-medium transition-colors ${
                    status === "NONE" || status === "DRAFT" || status === "NEEDS_INFO" || status === "REJECTED"
                      ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] hover:bg-[color:var(--color-brand-hover)]"
                      : "border border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-[color:var(--color-text)] hover:bg-[color:var(--color-surface-hover)]"
                  }`}
                >
                  {action}
                </Link>
              </div>
              {it.decisionNote && (
                <div className="mt-3 rounded-xl border border-[color:var(--color-warning)]/40 bg-[color:var(--color-warning-soft)] px-3.5 py-3">
                  <p className="text-[12px] font-semibold text-[color:var(--color-warning-ink)]">
                    {L.common.messageFromTeam}
                  </p>
                  <p className="mt-0.5 whitespace-pre-line text-[12.5px] leading-relaxed text-[color:var(--color-warning-ink)]">
                    {it.decisionNote}
                  </p>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </SiteShell>
  );
}
