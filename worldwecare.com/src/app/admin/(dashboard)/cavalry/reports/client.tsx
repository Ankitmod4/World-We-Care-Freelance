"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import { REPORT_TABS, type ReportTab } from "../constants";
import {
  ReasonModal,
  ReportCard,
  cavalryAdminLabels,
  postJson,
  useToast,
  type AidDetail,
  type AidQueueReport,
  type AidReportList,
  type ReasonRequest,
} from "../shared";

/**
 * The Cavalry report queue: reports on help requests and incident
 * reports in the admin's sections, with resolve, dismiss and take
 * down, and a link to the request each one is about.
 */
export function CavalryReportsClient({
  initial,
  initialFilters,
}: {
  initial: AidReportList;
  initialFilters: { status: ReportTab; page: number };
}) {
  const t = useT();
  const L = cavalryAdminLabels(t);
  const toast = useToast();
  const [status, setStatus] = useState<ReportTab>(initialFilters.status);
  const [page, setPage] = useState(initialFilters.page);
  const [data, setData] = useState<AidReportList>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [modal, setModal] = useState<ReasonRequest | null>(null);
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ status, page: String(page), perPage: "25" });
    const res = await fetch(`/api/admin/cavalry/reports?${params}`, { cache: "no-store" }).catch(() => null);
    setLoading(false);
    if (!res?.ok) {
      setFailed(true);
      return;
    }
    const next = (await res.json()) as AidReportList;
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

  const takeDown = (r: AidQueueReport) =>
    setModal({
      title: t("admin.cavalry.req.takeDownTitle", "Resolve and take down"),
      intro: t(
        "admin.cavalry.req.takeDownIntro",
        "The request comes down for everyone and every open report on it closes. The author is told, with your reason.",
      ),
      label: t("admin.cavalry.req.reasonForAuthor", "Reason (the author reads this)"),
      minLength: 5,
      confirmLabel: t("admin.cavalry.req.takeDown", "Take down"),
      danger: true,
      submit: async (reason) => {
        const res = await postJson<AidDetail>(
          `/api/admin/cavalry/reports/${r.id}`,
          { action: "takeDown", reason },
          t("admin.cavalry.req.failed", "That didn't work. Try again."),
        );
        if (!res.ok) return res.error;
        setModal(null);
        toast.push(true, t("admin.cavalry.req.takenDownToast", "Taken down. The author has been told."));
        await load();
        return null;
      },
    });

  const totalPages = Math.max(1, Math.ceil(data.total / data.perPage));

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="text-[12.5px]">
        <Link href="/admin/cavalry" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← {t("admin.cavalry.req.backToQueue", "Cavalry requests")}
        </Link>
      </div>
      <header>
        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
          {t("admin.cavalry.req.reportsTitle", "Cavalry reports")}
        </h1>
        <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
          {t(
            "admin.cavalry.req.reportsIntro",
            "Reports on help requests and incident reports. Open ones are oldest first. Taking a request down closes every open report on it, and the author is told why.",
          )}
        </p>
      </header>

      <div className="flex gap-1.5 flex-wrap">
        {REPORT_TABS.map((s) => (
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
            {/* The list only counts the tab that is open. */}
            {status === s && data.total > 0 && (
              <span className="ml-1.5 tabular-nums opacity-80">{data.total.toLocaleString()}</span>
            )}
          </button>
        ))}
      </div>

      {failed && (
        <p className="text-[13.5px] text-[color:var(--color-danger)]">
          {t("admin.cavalry.req.reportsLoadFailed", "Couldn't load the reports.")}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            {t("admin.cavalry.req.retry", "Try again")}
          </button>
        </p>
      )}

      {data.items.length === 0 ? (
        <Card>
          <CardBody className="py-14 text-center text-[14px] font-medium">
            {status === "OPEN"
              ? t("admin.cavalry.req.reportsEmpty", "You're all caught up.")
              : t("admin.cavalry.req.nothingHere", "Nothing here")}
          </CardBody>
        </Card>
      ) : (
        <div className={cn("space-y-2.5 transition-opacity", loading && "opacity-60")}>
          {data.items.map((r) => (
            <ReportCard
              key={r.id}
              report={r}
              L={L}
              request={r.request}
              canTakeDown={r.request.status !== "REMOVED"}
              onTakeDown={() => takeDown(r)}
              onDone={async (res) => {
                if (res.ok) toast.push(true, res.message);
                else toast.push(false, res.error);
                await load();
              }}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <p className="text-[color:var(--color-text-muted)]">
            {t("admin.cavalry.req.pageOf", "Page {page} of {pages} · {total} total", {
              page: data.page,
              pages: totalPages,
              total: data.total.toLocaleString(),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              {t("admin.cavalry.req.previous", "Previous")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              {t("admin.cavalry.req.next", "Next")}
            </Button>
          </div>
        </div>
      )}

      <ReasonModal request={modal} onClose={() => setModal(null)} />
      {toast.node}
    </div>
  );
}
