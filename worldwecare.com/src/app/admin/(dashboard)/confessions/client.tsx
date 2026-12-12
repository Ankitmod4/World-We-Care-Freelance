"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import { STATUS_TABS, type StatusTab } from "./constants";
import {
  Pill,
  StatusPill,
  When,
  confessionAdminLabels,
  useToast,
  type AdminItem,
  type AdminList,
  type ConfessionAdminLabels,
} from "./shared";

interface Filters {
  status: StatusTab;
  /** A category slug, or "" for every category. */
  category: string;
  q: string;
  page: number;
}

interface CategoryOption {
  slug: string;
  name: string;
  emoji: string | null;
  isActive: boolean;
}

/**
 * The Confession Wall's queue. Status tabs with counts, a category
 * filter, search in the text, and one row per confession that opens
 * its moderation page. Above it, the wall's one setting: hold every
 * new confession for review.
 *
 * Full-width table on desktop, card list on mobile, like Verifications.
 */
export function ConfessionsQueueClient({
  initial,
  initialFilters,
  categories,
  initialSettings,
}: {
  initial: AdminList;
  initialFilters: Filters;
  categories: CategoryOption[];
  initialSettings: { requireApproval: boolean };
}) {
  const t = useT();
  const L = confessionAdminLabels(t);
  const toast = useToast();
  const [status, setStatus] = useState<StatusTab>(initialFilters.status);
  const [category, setCategory] = useState(initialFilters.category);
  const [q, setQ] = useState(initialFilters.q);
  const [page, setPage] = useState(initialFilters.page);
  const [data, setData] = useState<AdminList>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [requireApproval, setRequireApproval] = useState(initialSettings.requireApproval);
  const [savingSetting, setSavingSetting] = useState(false);
  // The server already read the first page with these filters.
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ status, page: String(page), perPage: "25" });
    if (category) params.set("category", category);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/confessions?${params}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setData((await res.json()) as AdminList);
    setLoading(false);
    // Keep the filters in the address so Back from a confession returns here.
    const shown = new URLSearchParams();
    if (status !== "PENDING") shown.set("status", status);
    if (category) shown.set("category", category);
    if (q.trim()) shown.set("q", q.trim());
    if (page > 1) shown.set("page", String(page));
    const qs = shown.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [status, category, q, page]);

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

  const saveRequireApproval = async (next: boolean) => {
    setSavingSetting(true);
    const res = await fetch("/api/admin/confessions/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requireApproval: next }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { requireApproval?: boolean; error?: string } | undefined;
    setSavingSetting(false);
    if (!res?.ok || typeof d?.requireApproval !== "boolean") {
      toast.push(false, d?.error ?? t("confess.admin.failed", "That didn't work. Try again."));
      return;
    }
    setRequireApproval(d.requireApproval);
    toast.push(
      true,
      d.requireApproval
        ? t("confess.admin.settingOnSaved", "New confessions now wait for a moderator.")
        : t("confess.admin.settingOffSaved", "New confessions now go straight on the wall, unless they have a banned word."),
    );
  };

  const empty = data.items.length === 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
            {t("confess.admin.title", "Confessions")}
          </h1>
          <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
            {t(
              "confess.admin.intro",
              "The Confession Wall. Waiting confessions are oldest first. You never see who wrote an anonymous one unless it has been reported and you look them up, which is recorded.",
            )}
          </p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Link href="/admin/confessions/reports">
            <Button variant="secondary" size="sm">
              {t("confess.admin.reportsLink", "Reports")}
            </Button>
          </Link>
          <Link href="/admin/confessions/categories">
            <Button variant="secondary" size="sm">
              {t("confess.admin.categoriesLink", "Categories")}
            </Button>
          </Link>
        </div>
      </header>

      {/* Settings */}
      <Card>
        <CardBody className="p-4 sm:p-5 flex items-start gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-medium">{t("confess.admin.requireApproval", "Hold every new confession for review")}</p>
            <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
              {requireApproval
                ? t(
                    "confess.admin.requireApprovalOn",
                    "On: every new confession waits here until a moderator approves it.",
                  )
                : t(
                    "confess.admin.requireApprovalOff",
                    "Off: new confessions go straight on the wall. Only ones with a banned word are held here for review.",
                  )}
            </p>
          </div>
          <Switch
            checked={requireApproval}
            disabled={savingSetting}
            onChange={(next) => void saveRequireApproval(next)}
            label={t("confess.admin.requireApproval", "Hold every new confession for review")}
          />
        </CardBody>
      </Card>

      {/* Filter bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <Input
              placeholder={t("confess.admin.search", "Search the text…")}
              value={q}
              onChange={(e) => change(() => setQ(e.target.value))}
            />
          </div>
          {categories.length > 0 && (
            <div className="relative">
              <select
                aria-label={t("confess.admin.categoryFilter", "Category")}
                value={category}
                onChange={(e) => change(() => setCategory(e.target.value))}
                className="h-11 w-full sm:w-auto pl-3 pr-9 rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-sm text-[color:var(--color-text)] appearance-none focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
              >
                <option value="">{t("confess.admin.allCategories", "All categories")}</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.emoji ? `${c.emoji} ` : ""}
                    {c.name}
                    {!c.isActive ? ` (${t("confess.admin.hidden", "hidden")})` : ""}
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
            const n = data.counts[s] ?? 0;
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
                {L.statuses[s]}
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
              {t("confess.admin.loadFailed", "Couldn't load the confessions.")}{" "}
              <button type="button" className="underline" onClick={load}>
                {t("confess.admin.retry", "Try again")}
              </button>
            </div>
          ) : empty ? (
            <div className="text-center py-14 px-4">
              <p className="text-[15px] font-medium">
                {q.trim()
                  ? t("confess.admin.noMatch", "Nothing matches that search.")
                  : status === "PENDING"
                    ? t("confess.admin.queueEmpty", "Nothing waiting for review")
                    : status === "REPORTED"
                      ? t("confess.admin.noReported", "No confession has an open report")
                      : t("confess.admin.nothingHere", "Nothing here")}
              </p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
                {status === "PENDING" && !q.trim()
                  ? t("confess.admin.queueEmptyHint", "Every confession that was held has a decision.")
                  : t("confess.admin.tryAnotherTab", "Try another tab.")}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <table className="w-full text-[13.5px] table-fixed">
                  <thead className="bg-[color:var(--color-surface-muted)]">
                    <tr className="text-left">
                      <Th className="w-[44%]">{t("confess.admin.colConfession", "Confession")}</Th>
                      <Th>{t("confess.admin.colAuthor", "Author")}</Th>
                      <Th>{t("confess.admin.colStatus", "Status")}</Th>
                      <Th className="w-20">{t("confess.admin.colReports", "Reports")}</Th>
                      <Th className="w-28">{t("confess.admin.colPosted", "Posted")}</Th>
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
                {data.items.map((r) => (
                  <Link
                    key={r.id}
                    href={`/admin/confessions/${r.id}`}
                    className="block p-4 hover:bg-[color:var(--color-surface-hover)] transition-colors"
                  >
                    <p className="text-[14px] line-clamp-3 whitespace-pre-wrap break-words">{r.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusPill status={r.status} L={L} />
                      {r.heldReason && <Pill tone={r.heldReason === "WORDS" ? "danger" : "warning"}>{L.held[r.heldReason]}</Pill>}
                      {r.openReports > 0 && (
                        <Pill tone="danger">{t("confess.admin.openReports", "Open reports: {n}", { n: r.openReports })}</Pill>
                      )}
                      <MediaPill row={r} t={t} />
                    </div>
                    <p className="mt-1.5 text-[12px] text-[color:var(--color-text-muted)] truncate">
                      {r.author ? r.author.name : t("confess.admin.anonymous", "Anonymous")}
                      {r.category && ` · ${r.category.emoji ? `${r.category.emoji} ` : ""}${r.category.name}`}
                      {" · "}
                      <When iso={r.createdAt} />
                    </p>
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

function MediaPill({ row, t }: { row: AdminItem; t: ReturnType<typeof useT> }) {
  if (row.video) return <Pill>{t("confess.admin.hasVideo", "Video")}</Pill>;
  if (row.imageUrl) return <Pill>{t("confess.admin.hasPhoto", "Photo")}</Pill>;
  return null;
}

function RowDesktop({ row, L, t }: { row: AdminItem; L: ConfessionAdminLabels; t: ReturnType<typeof useT> }) {
  const href = `/admin/confessions/${row.id}`;
  return (
    <tr className="border-t border-[color:var(--color-border-soft)] hover:bg-[color:var(--color-surface-hover)] transition-colors align-top">
      <td className="px-4 py-3">
        <Link href={href} className="block group">
          <p className="line-clamp-2 whitespace-pre-wrap break-words group-hover:text-[color:var(--color-brand)] transition-colors">
            {row.body}
          </p>
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {row.category && (
            <Pill>
              {row.category.emoji ? `${row.category.emoji} ` : ""}
              {row.category.name}
            </Pill>
          )}
          <MediaPill row={row} t={t} />
        </div>
      </td>
      <td className="px-4 py-3 truncate">
        {row.author ? (
          <span className="font-medium">{row.author.name}</span>
        ) : (
          <span className="italic text-[color:var(--color-text-muted)]">{t("confess.admin.anonymous", "Anonymous")}</span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col items-start gap-1">
          <StatusPill status={row.status} L={L} />
          {row.heldReason && <Pill tone={row.heldReason === "WORDS" ? "danger" : "warning"}>{L.held[row.heldReason]}</Pill>}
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
          {t("confess.admin.open", "Open")}
        </Link>
      </td>
    </tr>
  );
}
