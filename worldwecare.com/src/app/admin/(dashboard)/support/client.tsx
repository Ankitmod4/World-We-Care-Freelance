"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { useCan } from "@/components/admin/admin-access";
import { cn } from "@/lib/utils";
import { ESCALATION_TEAMS } from "@/lib/admin-permissions";
import { FILTER_TABS, KINDS, type AssignedKey, type FilterTab, type KindKey } from "./constants";
import {
  KindPill,
  PriorityPill,
  Ref,
  StatusPill,
  Waiting,
  supportAdminLabels,
  type SupportAdminLabels,
  type TicketList,
  type TicketListItem,
} from "./shared";

interface Filters {
  filter: FilterTab;
  kind: KindKey | "";
  assigned: AssignedKey;
  q: string;
  page: number;
}

type T = ReturnType<typeof useT>;

/**
 * The support queue: help requests, complaints, payment disputes and
 * appeals. Status tabs with counts, kind and assignee filters, search,
 * and one row per ticket that opens its conversation.
 *
 * "Needs work" (waiting for us or for the member) is the default, and
 * there the most urgent come first, then whoever has waited longest.
 * A Finance admin sees payment disputes only; the API decides that.
 */
export function SupportQueueClient({ initial, initialFilters }: { initial: TicketList; initialFilters: Filters }) {
  const t = useT();
  const L = supportAdminLabels(t);
  const supportTeam = useCan("support.manage");
  const [filter, setFilter] = useState<FilterTab>(initialFilters.filter);
  const [kind, setKind] = useState<KindKey | "">(initialFilters.kind);
  const [assigned, setAssigned] = useState<AssignedKey>(initialFilters.assigned);
  const [q, setQ] = useState(initialFilters.q);
  const [page, setPage] = useState(initialFilters.page);
  const [data, setData] = useState<TicketList>(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // The server already read the first page with these filters.
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ filter, page: String(page), perPage: "25" });
    if (kind) params.set("kind", kind);
    if (assigned) params.set("assigned", assigned);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/support/tickets?${params}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setData((await res.json()) as TicketList);
    setLoading(false);
    // Keep the filters in the address so Back from a ticket returns here.
    const shown = new URLSearchParams();
    if (filter !== "ACTIVE") shown.set("filter", filter);
    if (kind) shown.set("kind", kind);
    if (assigned) shown.set("assigned", assigned);
    if (q.trim()) shown.set("q", q.trim());
    if (page > 1) shown.set("page", String(page));
    const qs = shown.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [filter, kind, assigned, q, page]);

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
  const filtered = !!(q.trim() || kind || assigned);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header>
        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">{t("admin.support.title", "Support")}</h1>
        <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
          {supportTeam
            ? t(
                "admin.support.intro",
                "Help requests, complaints, payment disputes and appeals from members. Urgent ones come first, then whoever has waited longest. Replies reach the member as “<your first name> from World We Care”.",
              )
            : t(
                "admin.support.introFinance",
                "Payment disputes from members. Urgent ones come first, then whoever has waited longest. Replies reach the member as “<your first name> from World We Care”.",
              )}
        </p>
      </header>

      {/* Filter bar */}
      <div className="flex flex-col gap-3">
        <Input
          placeholder={t("admin.support.search", "Search the ref, subject, member name or email…")}
          value={q}
          onChange={(e) => change(() => setQ(e.target.value))}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {supportTeam && (
            <div className="flex gap-1.5 flex-wrap" role="group" aria-label={t("admin.support.kindFilter", "Kind")}>
              <Tab active={kind === ""} onClick={() => change(() => setKind(""))}>
                {t("admin.support.allKinds", "Every kind")}
              </Tab>
              {KINDS.map((k) => (
                <Tab key={k} active={kind === k} onClick={() => change(() => setKind(k))}>
                  {L.kindsPlural[k]}
                </Tab>
              ))}
            </div>
          )}
          <div className="flex gap-1.5 flex-wrap" role="group" aria-label={t("admin.support.assignedFilter", "Assigned to")}>
            <Tab active={assigned === ""} onClick={() => change(() => setAssigned(""))}>
              {t("admin.support.assignedEveryone", "Everyone")}
            </Tab>
            <Tab active={assigned === "me"} onClick={() => change(() => setAssigned("me"))}>
              {t("admin.support.assignedMe", "Mine")}
            </Tab>
            <Tab active={assigned === "none"} onClick={() => change(() => setAssigned("none"))}>
              {t("admin.support.assignedNone", "Unassigned")}
            </Tab>
          </div>
        </div>
        <div className="flex gap-1.5 flex-wrap" role="group" aria-label={t("admin.support.statusFilter", "Status")}>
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
              {t("admin.support.loadFailed", "Couldn't load the tickets.")}{" "}
              <button type="button" className="underline" onClick={load}>
                {t("admin.support.retry", "Try again")}
              </button>
            </div>
          ) : empty ? (
            <div className="text-center py-14 px-4">
              <p className="text-[15px] font-medium">
                {filtered
                  ? t("admin.support.noMatch", "Nothing matches these filters.")
                  : filter === "ACTIVE" || filter === "OPEN"
                    ? t("admin.support.queueEmpty", "Nobody is waiting for an answer")
                    : t("admin.support.nothingHere", "Nothing here")}
              </p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-[color:var(--color-text-muted)]">
                {(filter === "ACTIVE" || filter === "OPEN") && !filtered
                  ? t("admin.support.queueEmptyHint", "Every ticket has an answer.")
                  : t("admin.support.tryAnotherTab", "Try another tab.")}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <table className="w-full text-[13.5px] table-fixed">
                  <thead className="bg-[color:var(--color-surface-muted)]">
                    <tr className="text-left">
                      <Th className="w-[104px]">{t("admin.support.colRef", "Ref")}</Th>
                      <Th className="w-[36%]">{t("admin.support.colTicket", "Ticket")}</Th>
                      <Th>{t("admin.support.colMember", "Member")}</Th>
                      <Th className="w-24">{t("admin.support.colPriority", "Priority")}</Th>
                      <Th>{t("admin.support.colAssignee", "Assignee")}</Th>
                      <Th className="w-20">{t("admin.support.colWaiting", "Waiting")}</Th>
                      <th className="w-16" />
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
                    href={`/admin/support/${r.id}`}
                    className="block p-4 hover:bg-[color:var(--color-surface-hover)] transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Ref value={r.ref} />
                      <KindPill kind={r.kind} L={L} />
                      <StatusPill status={r.status} L={L} />
                      {r.priority !== "NORMAL" && <PriorityPill priority={r.priority} L={L} />}
                    </div>
                    <p className="mt-1.5 text-[14.5px] font-medium break-words">{r.subject}</p>
                    <p className="mt-1 text-[12px] text-[color:var(--color-text-muted)] truncate">
                      {r.member.name}
                      {r.category && ` · ${L.categories[r.category] ?? r.category}`}
                      {" · "}
                      {r.assignedTo ? r.assignedTo.name : t("admin.support.unassigned", "Unassigned")}
                      {" · "}
                      <Waiting iso={r.lastMessageAt} status={r.status} />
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
            {t("admin.support.pageOf", "Page {page} of {pages} · {total} total", {
              page: data.page,
              pages: totalPages,
              total: data.total.toLocaleString(),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              {t("admin.support.previous", "Previous")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              {t("admin.support.next", "Next")}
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

function RowDesktop({ row, L, t }: { row: TicketListItem; L: SupportAdminLabels; t: T }) {
  const href = `/admin/support/${row.id}`;
  return (
    <tr className="border-t border-[color:var(--color-border-soft)] hover:bg-[color:var(--color-surface-hover)] transition-colors align-top">
      <td className="px-4 py-3">
        <Link href={href} className="hover:underline">
          <Ref value={row.ref} />
        </Link>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <KindPill kind={row.kind} L={L} />
          {row.category && <span className="text-[11.5px] text-[color:var(--color-text-subtle)]">{L.categories[row.category] ?? row.category}</span>}
          {row.targetType && !row.category && (
            <span className="text-[11.5px] text-[color:var(--color-text-subtle)]">{L.targets[row.targetType] ?? row.targetType}</span>
          )}
          {row.escalatedTo && (
            <span className="rounded-full bg-[color:var(--color-warning)]/12 px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-warning)]">
              {t("admin.support.escalatedPill", "Escalated: {team}", { team: ESCALATION_TEAMS.find((x) => x.key === row.escalatedTo)?.label ?? row.escalatedTo })}
            </span>
          )}
        </div>
        <Link href={href} className="mt-1.5 block group">
          <p className="font-medium break-words group-hover:text-[color:var(--color-brand)] transition-colors">{row.subject}</p>
        </Link>
        <div className="mt-1">
          <StatusPill status={row.status} L={L} />
        </div>
      </td>
      <td className="px-4 py-3">
        <p className="font-medium truncate">{row.member.name}</p>
        <p className="text-[12px] text-[color:var(--color-text-muted)] truncate">{row.member.email}</p>
      </td>
      <td className="px-4 py-3">
        <PriorityPill priority={row.priority} L={L} />
      </td>
      <td className="px-4 py-3 truncate">
        {row.assignedTo ? (
          <span>{row.assignedTo.name}</span>
        ) : (
          <span className="text-[color:var(--color-text-subtle)]">{t("admin.support.unassigned", "Unassigned")}</span>
        )}
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        <Waiting iso={row.lastMessageAt} status={row.status} />
      </td>
      <td className="px-4 py-3 text-right pr-4">
        <Link href={href} className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline">
          {t("admin.support.open", "Open")}
        </Link>
      </td>
    </tr>
  );
}
