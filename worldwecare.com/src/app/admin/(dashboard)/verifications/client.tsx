"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { verificationLabels } from "@/lib/verification-labels";
import { cn } from "@/lib/utils";
import { STATUS_TABS, type StatusTab } from "./constants";
import { Avatar, KindPill, StatusPill, When, type AdminList, type AdminListItem, type VKind } from "./shared";

interface Filters {
  status: StatusTab;
  kind: VKind | "";
  q: string;
  page: number;
}

/**
 * The verification queue. Status tabs with counts, a kind filter when
 * the admin reviews more than one kind, search by name or email, and
 * one row per application that opens its review page.
 *
 * Full-width table on desktop, card list on mobile, like Members.
 */
export function VerificationsClient({ initial, initialFilters }: { initial: AdminList; initialFilters: Filters }) {
  const t = useT();
  const L = verificationLabels(t);
  const [status, setStatus] = useState<StatusTab>(initialFilters.status);
  const [kind, setKind] = useState<VKind | "">(initialFilters.kind);
  const [q, setQ] = useState(initialFilters.q);
  const [page, setPage] = useState(initialFilters.page);
  const [data, setData] = useState<AdminList>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // The server already read the first page with these filters.
  const firstLoad = useRef(true);

  const tabLabel = (s: StatusTab) => (s === "ALL" ? t("verify.admin.tabAll", "All") : L.statuses[s].label);
  const tabCount = (s: StatusTab) =>
    s === "ALL" ? Object.values(data.counts).reduce((a, b) => a + b, 0) : data.counts[s] ?? 0;

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ status, page: String(page), perPage: "25" });
    if (kind) params.set("kind", kind);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/verifications?${params}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setData((await res.json()) as AdminList);
    setLoading(false);
    // Keep the filters in the address so Back from an application returns here.
    const shown = new URLSearchParams();
    if (status !== "SUBMITTED") shown.set("status", status);
    if (kind) shown.set("kind", kind);
    if (q.trim()) shown.set("q", q.trim());
    if (page > 1) shown.set("page", String(page));
    const qs = shown.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [status, kind, q, page]);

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

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header>
        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
          {t("verify.admin.title", "Verifications")}
        </h1>
        <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
          {t(
            "verify.admin.intro",
            "Members applying to be verified as first responders, teachers or rescue organisations. Oldest first, so everyone waits about as long.",
          )}
        </p>
      </header>

      {/* Filter bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <Input
              placeholder={t("verify.admin.search", "Search by name or email…")}
              value={q}
              onChange={(e) => change(() => setQ(e.target.value))}
            />
          </div>
          {data.kinds.length > 1 && (
            <div className="relative">
              <select
                aria-label={t("verify.admin.kindFilter", "Kind")}
                value={kind}
                onChange={(e) => change(() => setKind(e.target.value as VKind | ""))}
                className="h-11 w-full sm:w-auto pl-3 pr-9 rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-sm text-[color:var(--color-text)] appearance-none focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
              >
                <option value="">{t("verify.admin.allKinds", "All kinds")}</option>
                {data.kinds.map((k) => (
                  <option key={k} value={k}>
                    {L.kinds[k].title}
                  </option>
                ))}
              </select>
              <svg
                className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 text-[color:var(--color-text-subtle)] pointer-events-none"
                viewBox="0 0 12 12"
                fill="none"
                aria-hidden
              >
                <path d="M3 5l3 3 3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          )}
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {STATUS_TABS.map((s) => {
            const n = tabCount(s);
            return (
              <button
                key={s}
                onClick={() => change(() => setStatus(s))}
                type="button"
                className={cn(
                  "px-3.5 h-9 rounded-full text-[12.5px] font-medium border transition-colors",
                  status === s
                    ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] border-transparent"
                    : "bg-[color:var(--color-surface)] text-[color:var(--color-text-muted)] border-[color:var(--color-border)] hover:text-[color:var(--color-text)]",
                )}
              >
                {tabLabel(s)}
                {n > 0 && <span className="ml-1.5 tabular-nums opacity-80">{n.toLocaleString()}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results */}
      <Card>
        <CardBody className={cn("p-0 overflow-hidden transition-opacity", loading && "opacity-60")}>
          {failed ? (
            <div className="text-center py-12 text-[13.5px] text-[color:var(--color-danger)]">
              {t("verify.admin.loadFailed", "Couldn't load the applications.")}{" "}
              <button type="button" className="underline" onClick={load}>
                {t("verify.admin.retry", "Try again")}
              </button>
            </div>
          ) : empty ? (
            <div className="text-center py-14 px-4">
              <p className="text-[15px] font-medium">
                {q.trim()
                  ? t("verify.admin.noMatch", "Nothing matches that search.")
                  : status === "SUBMITTED"
                    ? t("verify.admin.queueEmpty", "Nothing waiting for review")
                    : t("verify.admin.nothingHere", "Nothing here")}
              </p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
                {status === "SUBMITTED" && !q.trim()
                  ? t("verify.admin.queueEmptyHint", "Every application sent for review has a decision.")
                  : t("verify.admin.tryAnotherTab", "Try another tab.")}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <table className="w-full text-[13.5px]">
                  <thead className="bg-[color:var(--color-surface-muted)]">
                    <tr className="text-left">
                      <Th>{t("verify.admin.colApplicant", "Applicant")}</Th>
                      <Th>{t("verify.admin.colApplication", "Application")}</Th>
                      <Th>{t("verify.admin.colStatus", "Status")}</Th>
                      <Th>{t("verify.admin.colSubmitted", "Sent")}</Th>
                      <Th>{L.common.documents}</Th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r) => (
                      <RowDesktop key={r.id} row={r} L={L} openLabel={L.common.open} />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <div className="md:hidden divide-y divide-[color:var(--color-border-soft)]">
                {data.items.map((r) => (
                  <Link
                    key={r.id}
                    href={`/admin/verifications/${r.id}`}
                    className="flex items-center gap-3 p-4 hover:bg-[color:var(--color-surface-hover)] transition-colors"
                  >
                    <Avatar user={r.user} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-[14px] font-medium truncate">{r.title}</p>
{r.isUpdate ? (
          <StatusPill status="SUBMITTED" label={t("verify.admin.updatePill", "Update to review")} />
        ) : (
          <StatusPill status={r.status} label={L.statuses[r.status].label} />
        )}
                      </div>
                      <p className="text-[12px] text-[color:var(--color-text-muted)] truncate">
                        {L.kinds[r.kind].short} · {r.user.displayName} · {r.user.email}
                      </p>
                      <p className="text-[11.5px] text-[color:var(--color-text-subtle)] mt-0.5">
                        <When iso={r.submittedAt} /> ·{" "}
                        {r.documentCount === 1
                          ? t("verify.admin.docCountOne", "1 document")
                          : t("verify.admin.docCount", "{n} documents", { n: r.documentCount })}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {/* Pagination */}
      {data.totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <p className="text-[color:var(--color-text-muted)]">
            {t("verify.admin.pageOf", "Page {page} of {pages} · {total} total", {
              page: data.page,
              pages: data.totalPages,
              total: data.total.toLocaleString(),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              {t("verify.admin.previous", "Previous")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              disabled={page >= data.totalPages}
            >
              {t("verify.admin.next", "Next")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return (
    <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">
      {children}
    </th>
  );
}

function RowDesktop({
  row,
  L,
  openLabel,
}: {
  row: AdminListItem;
  L: ReturnType<typeof verificationLabels>;
  openLabel: string;
}) {
  const t = useT();
  const href = `/admin/verifications/${row.id}`;
  return (
    <tr className="border-t border-[color:var(--color-border-soft)] hover:bg-[color:var(--color-surface-hover)] transition-colors">
      <td className="px-4 py-3">
        <Link href={href} className="flex items-center gap-3 group">
          <Avatar user={row.user} />
          <div className="min-w-0">
            <p className="font-medium text-[color:var(--color-text)] group-hover:text-[color:var(--color-brand)] transition-colors truncate">
              {row.user.displayName}
            </p>
            <p className="text-[12.5px] text-[color:var(--color-text-muted)] truncate">{row.user.email}</p>
          </div>
        </Link>
      </td>
      <td className="px-4 py-3">
        <p className="font-medium truncate max-w-[22rem]">{row.title}</p>
        <p className="mt-0.5">
          <KindPill label={L.kinds[row.kind].short} />
        </p>
      </td>
      <td className="px-4 py-3">
{row.isUpdate ? (
          <StatusPill status="SUBMITTED" label={t("verify.admin.updatePill", "Update to review")} />
        ) : (
          <StatusPill status={row.status} label={L.statuses[row.status].label} />
        )}
      </td>
      <td className="px-4 py-3 text-[color:var(--color-text-muted)] whitespace-nowrap">
        <When iso={row.submittedAt} />
      </td>
      <td className="px-4 py-3 tabular-nums text-[color:var(--color-text-muted)]">{row.documentCount}</td>
      <td className="px-4 py-3 text-right pr-4">
        <Link href={href} className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline">
          {openLabel}
        </Link>
      </td>
    </tr>
  );
}
