"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import { REPORT_TABS, type ReportTab } from "../constants";
import { ReportCard, confessionAdminLabels, useToast, type ReportList } from "../shared";

/**
 * The wall's report queue: reports on confessions and on their
 * comments, with resolve, dismiss and "resolve and take down", and a
 * link to the confession each one is about.
 */
export function ConfessionReportsClient({
  initial,
  initialFilters,
}: {
  initial: ReportList;
  initialFilters: { status: ReportTab; page: number };
}) {
  const t = useT();
  const L = confessionAdminLabels(t);
  const toast = useToast();
  const [status, setStatus] = useState<ReportTab>(initialFilters.status);
  const [page, setPage] = useState(initialFilters.page);
  const [data, setData] = useState<ReportList>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ status, page: String(page), perPage: "25" });
    const res = await fetch(`/api/admin/confessions/reports?${params}`, { cache: "no-store" }).catch(() => null);
    setLoading(false);
    if (!res?.ok) {
      setFailed(true);
      return;
    }
    const next = (await res.json()) as ReportList;
    // Closing the last report on a page leaves it empty: step back one.
    if (next.items.length === 0 && page > 1) {
      setPage((p) => Math.max(1, p - 1));
      return;
    }
    setData(next);
    const shown = new URLSearchParams();
    if (status !== "OPEN") shown.set("status", status);
    if (page > 1) shown.set("page", String(page));
    const qs = shown.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [status, page]);

  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    void load();
  }, [load]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="text-[12.5px]">
        <Link href="/admin/confessions" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← {t("confess.admin.backToQueue", "Confessions")}
        </Link>
      </div>
      <header>
        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
          {t("confess.admin.reportsTitle", "Confession reports")}
        </h1>
        <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
          {t(
            "confess.admin.reportsIntro",
            "Reports on confessions and their comments. Open ones are oldest first. Taking something down closes every open report on it, and the people who reported it are told.",
          )}
        </p>
      </header>

      <div className="flex gap-1.5 flex-wrap">
        {REPORT_TABS.map((s) => {
          const n = data.counts[s] ?? 0;
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
              className={cn(
                "px-3.5 h-9 rounded-full text-[12.5px] font-medium border transition-colors",
                status === s
                  ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] border-transparent"
                  : "bg-[color:var(--color-surface)] text-[color:var(--color-text-muted)] border-[color:var(--color-border)] hover:text-[color:var(--color-text)]",
              )}
            >
              {L.reportStatuses[s]}
              {n > 0 && <span className="ml-1.5 tabular-nums opacity-80">{n.toLocaleString()}</span>}
            </button>
          );
        })}
      </div>

      {failed && (
        <p className="text-[13.5px] text-[color:var(--color-danger)]">
          {t("confess.admin.reportsLoadFailed", "Couldn't load the reports.")}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            {t("confess.admin.retry", "Try again")}
          </button>
        </p>
      )}

      {data.items.length === 0 ? (
        <Card>
          <CardBody className="py-14 text-center text-[14px] font-medium">
            {status === "OPEN"
              ? t("confess.admin.reportsEmpty", "You're all caught up.")
              : t("confess.admin.nothingHere", "Nothing here")}
          </CardBody>
        </Card>
      ) : (
        <div className={cn("space-y-2.5 transition-opacity", loading && "opacity-60")}>
          {data.items.map((r) => (
            <ReportCard
              key={r.id}
              report={r}
              L={L}
              showConfessionLink
              onDone={async (res) => {
                if (res.ok) toast.push(true, res.message);
                else toast.push(false, res.error);
                await load();
              }}
            />
          ))}
        </div>
      )}

      {data.totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <p className="text-[color:var(--color-text-muted)]">
            {t("confess.admin.pageOf", "Page {page} of {pages} · {total} total", {
              page: data.page,
              pages: data.totalPages,
              total: data.total.toLocaleString(),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              {t("confess.admin.previous", "Previous")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              disabled={page >= data.totalPages}
            >
              {t("confess.admin.next", "Next")}
            </Button>
          </div>
        </div>
      )}

      {toast.node}
    </div>
  );
}
