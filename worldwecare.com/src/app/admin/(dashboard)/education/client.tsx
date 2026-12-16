"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import { FILTER_TABS, type FilterTab } from "./constants";
import { TeacherChangesButton } from "./teachers/link-button";
import {
  AudiencePill,
  CategoryPill,
  LevelPill,
  StatusPill,
  When,
  eduAdminLabels,
  type CourseList,
  type CourseListItem,
  type EduAdminLabels,
} from "./shared";

interface Filters {
  filter: FilterTab;
  q: string;
  page: number;
}

type T = ReturnType<typeof useT>;

/**
 * The course review queue: status tabs with counts, search, and one
 * row per course that opens its review page.
 *
 * Full-width table on desktop, card list on mobile, like Cavalry and
 * Confessions.
 */
export function EducationQueueClient({ initial, initialFilters }: { initial: CourseList; initialFilters: Filters }) {
  const t = useT();
  const L = eduAdminLabels(t);
  const [filter, setFilter] = useState<FilterTab>(initialFilters.filter);
  const [q, setQ] = useState(initialFilters.q);
  const [page, setPage] = useState(initialFilters.page);
  const [data, setData] = useState<CourseList>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // The server already read the first page with these filters.
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ filter, page: String(page), perPage: "25" });
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/education/courses?${params}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setData((await res.json()) as CourseList);
    setLoading(false);
    // Keep the filters in the address so Back from a course returns here.
    const shown = new URLSearchParams();
    if (filter !== "PENDING") shown.set("filter", filter);
    if (q.trim()) shown.set("q", q.trim());
    if (page > 1) shown.set("page", String(page));
    const qs = shown.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [filter, q, page]);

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

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
            {t("admin.edu.title", "Courses")}
          </h1>
          <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
            {t(
              "admin.edu.intro",
              "Every new course is reviewed before students can find it. Waiting ones are oldest first. The teacher is told about every decision.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <TeacherChangesButton />
          <Link href="/admin/education/categories">
            <Button variant="secondary" size="sm">
              {t("admin.edu.categoriesLink", "Categories")}
            </Button>
          </Link>
        </div>
      </header>

      {/* Filter bar */}
      <div className="flex flex-col gap-3">
        <Input
          placeholder={t("admin.edu.search", "Search the title, summary or teacher…")}
          value={q}
          onChange={(e) => change(() => setQ(e.target.value))}
        />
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
              {t("admin.edu.loadFailed", "Couldn't load the courses.")}{" "}
              <button type="button" className="underline" onClick={load}>
                {t("admin.edu.retry", "Try again")}
              </button>
            </div>
          ) : empty ? (
            <div className="text-center py-14 px-4">
              <p className="text-[15px] font-medium">
                {q.trim()
                  ? t("admin.edu.noMatch", "Nothing matches that search.")
                  : filter === "PENDING"
                    ? t("admin.edu.queueEmpty", "No course is waiting for review")
                    : t("admin.edu.nothingHere", "Nothing here")}
              </p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
                {filter === "PENDING" && !q.trim()
                  ? t("admin.edu.queueEmptyHint", "Every course sent in for review has a decision.")
                  : t("admin.edu.tryAnotherTab", "Try another tab.")}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <table className="w-full text-[13.5px] table-fixed">
                  <thead className="bg-[color:var(--color-surface-muted)]">
                    <tr className="text-left">
                      <Th className="w-[38%]">{t("admin.edu.colCourse", "Course")}</Th>
                      <Th>{t("admin.edu.colTeacher", "Teacher")}</Th>
                      <Th>{t("admin.edu.colStatus", "Status")}</Th>
                      <Th className="w-20">{t("admin.edu.colClasses", "Classes")}</Th>
                      <Th className="w-20">{t("admin.edu.colEnrolled", "Enrolled")}</Th>
                      <Th className="w-28">{filter === "PENDING" ? t("admin.edu.colSubmitted", "Sent in") : t("admin.edu.colUpdated", "Last changed")}</Th>
                      <th className="w-16" />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((r) => (
                      <RowDesktop key={r.id} row={r} L={L} t={t} pending={filter === "PENDING"} />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <div className="md:hidden divide-y divide-[color:var(--color-border-soft)]">
                {data.items.map((r) => (
                  <Link
                    key={r.id}
                    href={`/admin/education/courses/${r.id}`}
                    className="block p-4 hover:bg-[color:var(--color-surface-hover)] transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CategoryPill category={r.category} />
                      <AudiencePill audience={r.audience} L={L} />
                      <LevelPill level={r.level} L={L} />
                    </div>
                    <p className="mt-1.5 text-[14.5px] font-medium break-words">{r.title}</p>
                    <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)] line-clamp-2 break-words">{r.summary}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusPill status={r.status} L={L} />
                    </div>
                    <p className="mt-1.5 text-[12px] text-[color:var(--color-text-muted)] truncate">
                      {r.teacher.name}
                      {` · ${r.language}`}
                      {" · "}
                      {t("admin.edu.classesN", "Classes: {n}", { n: r.sessionCount })}
                      {" · "}
                      {t("admin.edu.enrolledN", "Enrolled: {n}", { n: r.enrollmentCount })}
                      {" · "}
                      <When iso={whenOf(r, filter === "PENDING")} />
                    </p>
                  </Link>
                ))}
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <p className="text-[color:var(--color-text-muted)]">
            {t("admin.edu.pageOf", "Page {page} of {pages} · {total} total", {
              page: data.page,
              pages: totalPages,
              total: data.total.toLocaleString(),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              {t("admin.edu.previous", "Previous")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              {t("admin.edu.next", "Next")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** In the review queue, when it was sent in; elsewhere, when it last changed. */
function whenOf(r: CourseListItem, pending: boolean): string {
  return pending ? (r.submittedAt ?? r.updatedAt) : r.updatedAt;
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

function RowDesktop({ row, L, t, pending }: { row: CourseListItem; L: EduAdminLabels; t: T; pending: boolean }) {
  const href = `/admin/education/courses/${row.id}`;
  return (
    <tr className="border-t border-[color:var(--color-border-soft)] hover:bg-[color:var(--color-surface-hover)] transition-colors align-top">
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryPill category={row.category} />
          <AudiencePill audience={row.audience} L={L} />
          <LevelPill level={row.level} L={L} />
        </div>
        <Link href={href} className="mt-1.5 block group">
          <p className="font-medium break-words group-hover:text-[color:var(--color-brand)] transition-colors">{row.title}</p>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)] line-clamp-2 break-words">{row.summary}</p>
        </Link>
      </td>
      <td className="px-4 py-3">
        <p className="font-medium truncate">{row.teacher.name}</p>
        <p className="text-[12px] text-[color:var(--color-text-muted)] truncate">{row.language}</p>
      </td>
      <td className="px-4 py-3">
        <StatusPill status={row.status} L={L} />
      </td>
      <td className="px-4 py-3 tabular-nums">
        {row.sessionCount > 0 ? row.sessionCount : <span className="text-[color:var(--color-text-subtle)]">0</span>}
      </td>
      <td className="px-4 py-3 tabular-nums">
        {row.enrollmentCount > 0 ? row.enrollmentCount : <span className="text-[color:var(--color-text-subtle)]">0</span>}
      </td>
      <td className="px-4 py-3 text-[color:var(--color-text-muted)] whitespace-nowrap">
        <When iso={whenOf(row, pending)} />
      </td>
      <td className="px-4 py-3 text-right pr-4">
        <Link href={href} className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline">
          {t("admin.edu.open", "Open")}
        </Link>
      </td>
    </tr>
  );
}
