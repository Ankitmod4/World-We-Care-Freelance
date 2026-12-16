"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import { FILTER_TABS, type FilterTab, type SectionKey } from "./constants";
import { CompletedStats } from "./completed-stats";
import {
  HeldPill,
  KindPill,
  Pill,
  SectionPill,
  StatusPill,
  UrgencyPill,
  When,
  cavalryAdminLabels,
  placeOf,
  type AidList,
  type AidListItem,
  type CavalryAdminLabels,
} from "./shared";

interface Filters {
  filter: FilterTab;
  /** "" for every section this admin moderates. */
  section: SectionKey | "";
  q: string;
  page: number;
}

type T = ReturnType<typeof useT>;

/**
 * The Cavalry queue: help requests (Rescue) and incident reports
 * (First Responders). Status tabs with counts, section tabs when the
 * admin moderates both, search, and one row per request that opens
 * its moderation page.
 *
 * Full-width table on desktop, card list on mobile, like Confessions.
 */
export function CavalryQueueClient({ initial, initialFilters }: { initial: AidList; initialFilters: Filters }) {
  const t = useT();
  const L = cavalryAdminLabels(t);
  const [filter, setFilter] = useState<FilterTab>(initialFilters.filter);
  const [section, setSection] = useState<SectionKey | "">(initialFilters.section);
  const [q, setQ] = useState(initialFilters.q);
  const [page, setPage] = useState(initialFilters.page);
  const [data, setData] = useState<AidList>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // The server already read the first page with these filters.
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ filter, page: String(page), perPage: "25" });
    if (section) params.set("section", section);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/cavalry/requests?${params}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setData((await res.json()) as AidList);
    setLoading(false);
    // Keep the filters in the address so Back from a request returns here.
    const shown = new URLSearchParams();
    if (filter !== "PENDING") shown.set("filter", filter);
    if (section) shown.set("section", section);
    if (q.trim()) shown.set("q", q.trim());
    if (page > 1) shown.set("page", String(page));
    const qs = shown.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [filter, section, q, page]);

  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    const timer = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  const change = (fn: () => void) => {
    fn();
    setPage(1);
  };

  const empty = data.items.length === 0;
  const totalPages = Math.max(1, Math.ceil(data.total / data.perPage));
  const bothSections = data.sections.length > 1;
  const intro =
    data.sections.length === 1
      ? data.sections[0] === "RESCUE"
        ? t(
            "admin.cavalry.req.introRescue",
            "Rescue help requests. Waiting ones were held for a banned word and are oldest first. Every decision is sent to the author.",
          )
        : t(
            "admin.cavalry.req.introResponders",
            "First Responders incident reports. Waiting ones were held for a banned word and are oldest first. Every decision is sent to the author.",
          )
      : t(
          "admin.cavalry.req.intro",
          "Rescue help requests and First Responders incident reports. Waiting ones were held for a banned word and are oldest first. Every decision is sent to the author.",
        );

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
            {t("admin.cavalry.req.title", "Cavalry requests")}
          </h1>
          <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">{intro}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Link href="/admin/cavalry/reports">
            <Button variant="secondary" size="sm">
              {t("admin.cavalry.req.reportsLink", "Reports")}
            </Button>
          </Link>
        </div>
      </header>

      <CompletedStats stats={data.completed} onShowCompleted={() => change(() => setFilter("COMPLETED"))} />

      {/* Filter bar */}
      <div className="flex flex-col gap-3">
        <Input
          placeholder={t("admin.cavalry.req.search", "Search the title, text, author or city…")}
          value={q}
          onChange={(e) => change(() => setQ(e.target.value))}
        />
        {bothSections && (
          <div className="flex gap-1.5 flex-wrap" role="group" aria-label={t("admin.cavalry.req.sectionFilter", "Section")}>
            <Tab active={section === ""} onClick={() => change(() => setSection(""))}>
              {t("admin.cavalry.req.allSections", "Both sections")}
            </Tab>
            {data.sections.map((s) => (
              <Tab key={s} active={section === s} onClick={() => change(() => setSection(s))}>
                {L.sections[s]}
              </Tab>
            ))}
          </div>
        )}
        <div className="flex gap-1.5 flex-wrap">
          {FILTER_TABS.map((f) => {
            const n = data.counts[f] ?? 0;
            return (
              <Tab key={f} active={filter === f} onClick={() => change(() => setFilter(f))}>
                {L.filters[f]}
                {n > 0 && <span className="ml-1.5 tabular-nums opacity-80">{n.toLocaleString()}</span>}
              </Tab>
            );
          })}
        </div>
      </div>

      {/* Results */}
      <Card>
        <CardBody className={cn("p-0 overflow-hidden transition-opacity", loading && "opacity-60")}>
          {failed ? (
            <div className="text-center py-12 text-[13.5px] text-[color:var(--color-danger)]">
              {t("admin.cavalry.req.loadFailed", "Couldn't load the requests.")}{" "}
              <button type="button" className="underline" onClick={load}>
                {t("admin.cavalry.req.retry", "Try again")}
              </button>
            </div>
          ) : empty ? (
            <div className="text-center py-14 px-4">
              <p className="text-[15px] font-medium">
                {q.trim()
                  ? t("admin.cavalry.req.noMatch", "Nothing matches that search.")
                  : filter === "PENDING"
                    ? t("admin.cavalry.req.queueEmpty", "Nothing waiting for review")
                    : filter === "REPORTED"
                      ? t("admin.cavalry.req.noReported", "No request has an open report")
                      : t("admin.cavalry.req.nothingHere", "Nothing here")}
              </p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
                {filter === "PENDING" && !q.trim()
                  ? t("admin.cavalry.req.queueEmptyHint", "Every request that was held has a decision.")
                  : t("admin.cavalry.req.tryAnotherTab", "Try another tab.")}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <table className="w-full text-[13.5px] table-fixed">
                  <thead className="bg-[color:var(--color-surface-muted)]">
                    <tr className="text-left">
                      <Th className="w-[42%]">{t("admin.cavalry.req.colRequest", "Request")}</Th>
                      <Th>{t("admin.cavalry.req.colAuthor", "Author and place")}</Th>
                      <Th>{t("admin.cavalry.req.colStatus", "Status")}</Th>
                      <Th className="w-20">{t("admin.cavalry.req.colReports", "Reports")}</Th>
                      <Th className="w-28">{t("admin.cavalry.req.colPosted", "Posted")}</Th>
                      <th className="w-20" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r) => (
                      <RowDesktop key={r.id} row={r} L={L} t={t} />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <div className="md:hidden divide-y divide-[color:var(--color-border-soft)]">
                {data.items.map((r) => {
                  const place = placeOf(r);
                  return (
                    <Link
                      key={r.id}
                      href={`/admin/cavalry/${r.id}`}
                      className="block p-4 hover:bg-[color:var(--color-surface-hover)] transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SectionPill section={r.section} L={L} />
                        <KindPill kind={r.kind} L={L} />
                        <UrgencyPill urgency={r.urgency} L={L} />
                      </div>
                      <p className="mt-1.5 text-[14.5px] font-medium break-words">{r.title}</p>
                      <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)] line-clamp-2 whitespace-pre-wrap break-words">
                        {r.excerpt}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <StatusPill status={r.status} L={L} />
                        {r.heldReason && <HeldPill reason={r.heldReason} L={L} />}
                        {r.openReports > 0 && (
                          <Pill tone="danger">{t("admin.cavalry.req.openReports", "Open reports: {n}", { n: r.openReports })}</Pill>
                        )}
                      </div>
                      <p className="mt-1.5 text-[12px] text-[color:var(--color-text-muted)] truncate">
                        {r.author.name}
                        {place && ` · ${place}`}
                        {" · "}
                        <When iso={r.createdAt} />
                      </p>
                    </Link>
                  );
                })}
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {/* Pagination */}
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
    </div>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      type="button"
      aria-pressed={active}
      className={cn(
        "px-3.5 h-9 rounded-full text-[12.5px] font-medium border transition-colors",
        active
          ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] border-transparent"
          : "bg-[color:var(--color-surface)] text-[color:var(--color-text-muted)] border-[color:var(--color-border)] hover:text-[color:var(--color-text)]",
      )}
    >
      {children}
    </button>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th
      className={cn(
        "px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]",
        className,
      )}
    >
      {children}
    </th>
  );
}

function RowDesktop({ row, L, t }: { row: AidListItem; L: CavalryAdminLabels; t: T }) {
  const href = `/admin/cavalry/${row.id}`;
  const place = placeOf(row);
  return (
    <tr className="border-t border-[color:var(--color-border-soft)] hover:bg-[color:var(--color-surface-hover)] transition-colors align-top">
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <SectionPill section={row.section} L={L} />
          <KindPill kind={row.kind} L={L} />
          <UrgencyPill urgency={row.urgency} L={L} />
        </div>
        <Link href={href} className="mt-1.5 block group">
          <p className="font-medium break-words group-hover:text-[color:var(--color-brand)] transition-colors">{row.title}</p>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)] line-clamp-2 whitespace-pre-wrap break-words">
            {row.excerpt}
          </p>
        </Link>
      </td>
      <td className="px-4 py-3">
        <p className="font-medium truncate">{row.author.name}</p>
        {place && <p className="text-[12px] text-[color:var(--color-text-muted)] truncate">{place}</p>}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col items-start gap-1">
          <StatusPill status={row.status} L={L} />
          {row.heldReason && <HeldPill reason={row.heldReason} L={L} />}
        </div>
      </td>
      <td className="px-4 py-3 tabular-nums">
        {row.openReports > 0 ? (
          <span className="font-semibold text-[color:var(--color-danger)]">{row.openReports}</span>
        ) : (
          <span className="text-[color:var(--color-text-subtle)]">0</span>
        )}
      </td>
      <td className="px-4 py-3 text-[color:var(--color-text-muted)] whitespace-nowrap">
        <When iso={row.createdAt} />
      </td>
      <td className="px-4 py-3 text-right pr-4">
        <Link href={href} className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline">
          {t("admin.cavalry.req.open", "Open")}
        </Link>
      </td>
    </tr>
  );
}
