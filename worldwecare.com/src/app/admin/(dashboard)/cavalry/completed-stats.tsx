"use client";

/**
 * Completed activities in the sections this admin moderates (PDF 3.1
 * "track completed rescue activities"): resolved requests and the
 * members who helped, kept apart from those closed without being
 * resolved. The "Completed" tab lists them.
 */

import { Card, CardBody } from "@/components/ui/card";
import { useT } from "@/components/site/locale-context";
import type { AidCompletedStats } from "@/lib/aid-stats";

export function CompletedStats({ stats, onShowCompleted }: { stats: AidCompletedStats | undefined; onShowCompleted?: () => void }) {
  const t = useT();
  if (!stats) return null;
  const tiles = [
    { n: stats.completed, label: t("admin.cavalry.completed.allTime", "Completed, all time") },
    { n: stats.completedThisMonth, label: t("admin.cavalry.completed.thisMonth", "Completed this month") },
    { n: stats.helpers, label: t("admin.cavalry.completed.helpers", "Members who helped, all time") },
    { n: stats.helpersThisMonth, label: t("admin.cavalry.completed.helpersThisMonth", "Members who helped this month") },
    { n: stats.closed, label: t("admin.cavalry.completed.closed", "Closed without being resolved") },
  ];
  return (
    <Card>
      <CardBody>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
            {t("admin.cavalry.completed.title", "Completed activities")}
          </h2>
          {onShowCompleted && (
            <button type="button" onClick={onShowCompleted} className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline">
              {t("admin.cavalry.completed.show", "Show completed")}
            </button>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tiles.map((x) => (
            <div key={x.label} className="rounded-[12px] bg-[color:var(--color-surface-muted)] p-3">
              <dd className="text-[22px] font-semibold leading-none tabular-nums tracking-[-0.02em]">{x.n.toLocaleString()}</dd>
              <dt className="mt-1.5 text-[12px] leading-snug text-[color:var(--color-text-muted)]">{x.label}</dt>
            </div>
          ))}
        </dl>
      </CardBody>
    </Card>
  );
}
