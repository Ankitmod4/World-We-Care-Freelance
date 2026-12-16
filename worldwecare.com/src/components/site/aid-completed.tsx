"use client";

/**
 * Completed activities on a Cavalry section page (PDF 3.1 "track
 * completed rescue activities"): totals, then the latest few that were
 * resolved. Closed-without-being-resolved is counted apart and has its
 * own link, so a withdrawn request never reads as a rescue done.
 */

import Link from "next/link";
import type { CavalrySection } from "@prisma/client";
import type { AidCompletedStats } from "@/lib/aid-stats";
import type { AidRequestCard } from "@/lib/aid-requests";
import { useT } from "./locale-context";
import { AidCard } from "./aid-parts";
import { CARD } from "./cavalry-client";

export function AidCompletedBlock({
  section,
  completed,
}: {
  section: CavalrySection;
  completed: { stats: AidCompletedStats; recent: AidRequestCard[] };
}) {
  const t = useT();
  const rescue = section === "RESCUE";
  const s = completed.stats;
  const tiles = [
    {
      n: s.completed,
      label: rescue ? t("cavalry.completed.requests", "Requests completed") : t("cavalry.completed.incidents", "Incidents resolved"),
      sub: t("cavalry.completed.thisMonth", "{n} this month", { n: s.completedThisMonth.toLocaleString() }),
    },
    {
      n: s.helpers,
      label: rescue ? t("cavalry.completed.helpers", "Volunteers who helped") : t("cavalry.completed.responders", "Responders who helped"),
      sub: t("cavalry.completed.thisMonth", "{n} this month", { n: s.helpersThisMonth.toLocaleString() }),
    },
    {
      n: s.closed,
      label: t("cavalry.completed.closed", "Closed without being resolved"),
      sub: t("cavalry.completed.allTime", "All time"),
    },
  ];
  const base = `/cavalry/requests?section=${section}`;

  return (
    <section className="mb-9">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
            {rescue
              ? t("cavalry.completed.title", "Completed rescue activities")
              : t("cavalry.completed.titleResponders", "Resolved incidents")}
          </h2>
          <p className="mt-0.5 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
            {t("cavalry.completed.blurb", "Requests marked resolved, and the members who helped get them there.")}
          </p>
        </div>
        <span className="flex flex-wrap gap-3">
          <Link href={`${base}&status=completed`} className="text-[13px] font-semibold text-[color:var(--color-brand)] hover:underline">
            {t("cavalry.completed.seeAll", "See all completed")}
          </Link>
          <Link href={`${base}&status=closed`} className="text-[13px] font-semibold text-[color:var(--color-text-muted)] hover:underline">
            {t("cavalry.completed.seeClosed", "See closed")}
          </Link>
        </span>
      </header>

      <dl className="mb-3 grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
        {tiles.map((x) => (
          <div key={x.label} className={`${CARD} p-4`}>
            <dd className="text-[26px] font-semibold leading-none tabular-nums tracking-[-0.02em]">{x.n.toLocaleString()}</dd>
            <dt className="mt-1.5 text-[12.5px] leading-snug text-[color:var(--color-text-muted)]">{x.label}</dt>
            <dd className="mt-0.5 text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">{x.sub}</dd>
          </div>
        ))}
      </dl>

      {completed.recent.length === 0 ? (
        <div className={`${CARD} p-6 text-center`}>
          <p className="text-[13.5px] text-[color:var(--color-text-muted)]">
            {t("cavalry.completed.none", "Nothing has been marked resolved yet.")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {completed.recent.map((r) => (
            <AidCard key={r.id} item={r} compact />
          ))}
        </div>
      )}
    </section>
  );
}
