"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useCanOpen } from "@/components/admin/admin-access";

interface Entry {
  id: string;
  action: string;
  createdAt: string;
  reason: string | null;
  admin: { id: string; displayName: string; email: string } | null;
  targetUser: { id: string; displayName: string; email: string } | null;
  meta: unknown;
}

interface ListResponse {
  items: Entry[];
  total: number;
  page: number;
  totalPages: number;
  actions: string[];
}

interface MemberOption {
  id: string;
  displayName: string;
  email: string;
}

/** Actions whose code doesn't read well on its own. */
const ACTION_LABELS: Record<string, string> = {
  ACTIVITY_REVIEWED: "Reviewed unusual activity",
  CONTENT_MARKED_SENSITIVE: "Added a content warning",
  CONTENT_UNMARKED_SENSITIVE: "Removed a content warning",
  COURSE_MATERIAL_REMOVED: "Removed learning material",
  ADMIN_CHANGE: "Change",
  TEACHER_PROFILE_REVIEWED: "Looked at a teacher profile change",
  TEACHER_PROFILE_REVERTED: "Put a teacher profile back",
};

/** USER_PASSWORD_RESET_SENT → "User password reset sent". */
function actionLabel(a: string): string {
  if (ACTION_LABELS[a]) return ACTION_LABELS[a];
  const s = a.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A short, readable line from the entry's details. Never secrets: the log never stores them. */
function metaSummary(meta: unknown): string {
  if (!meta || typeof meta !== "object") return "";
  const parts: string[] = [];
  for (const [k, v] of Object.entries(meta as Record<string, unknown>)) {
    if (k === "adminTargetId" || k === "roleId" || k === "kind" || k === "what" || k === "method") continue;
    if (v === null || v === undefined || v === "") continue;
    // A suspension's end date reads better in the admin's own time.
    if (k === "until" && typeof v === "string" && !Number.isNaN(Date.parse(v))) {
      parts.push(`until: ${new Date(v).toLocaleString()}`);
      continue;
    }
    const text = typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : JSON.stringify(v);
    parts.push(`${k}: ${text}`);
  }
  const line = parts.join(" · ");
  return line.length > 220 ? `${line.slice(0, 217)}…` : line;
}

/** Keep the member and search filters in the address bar, so a filtered log can be shared or reloaded. */
function syncUrl(targetUserId: string, q: string) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  if (targetUserId) params.set("targetUserId", targetUserId);
  if (q.trim()) params.set("q", q.trim());
  const qs = params.toString();
  const next = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(window.history.state, "", next);
  }
}

/**
 * /admin/audit-log — what the team did, newest first (requirement 7.1).
 * Anyone with system.audit (Super Admins always). Entries stay when the
 * admin who made them is deleted; they show as "Deleted admin".
 */
export function AuditLogClient({
  initialTargetUserId = "",
  initialQ = "",
}: {
  initialTargetUserId?: string;
  initialQ?: string;
}) {
  const canOpen = useCanOpen();
  const canOpenAdmins = canOpen("/admin/admins");
  const canOpenMembers = canOpen("/admin/users");

  const [admins, setAdmins] = useState<{ id: string; displayName: string }[]>([]);
  const [adminsFromApi, setAdminsFromApi] = useState(false);
  const [adminId, setAdminId] = useState("");
  const [action, setAction] = useState("");
  const [targetUserId, setTargetUserId] = useState(initialTargetUserId);
  const [member, setMember] = useState<MemberOption | null>(null);
  const [q, setQ] = useState(initialQ);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Following a link here again (the sidebar, or a member's page) brings new filters.
  useEffect(() => {
    setTargetUserId(initialTargetUserId);
    setQ(initialQ);
  }, [initialTargetUserId, initialQ]);

  useEffect(() => {
    syncUrl(targetUserId, q);
  }, [targetUserId, q]);

  // The team list is Super Admin only. Anyone else picks from the admins seen in the log.
  useEffect(() => {
    if (!canOpenAdmins) return;
    fetch("/api/admin/admins?perPage=100", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items: { id: string; displayName: string }[] } | null) => {
        if (d) {
          setAdmins(d.items);
          setAdminsFromApi(true);
        }
      })
      .catch(() => {});
  }, [canOpenAdmins]);

  useEffect(() => {
    if (adminsFromApi || !data) return;
    setAdmins((prev) => {
      const seen = new Map(prev.map((a) => [a.id, a]));
      for (const e of data.items) if (e.admin && !seen.has(e.admin.id)) seen.set(e.admin.id, e.admin);
      return seen.size === prev.length ? prev : [...seen.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
    });
  }, [data, adminsFromApi]);

  // Name the member being filtered on: from a row, else from the log itself, else ask.
  useEffect(() => {
    if (!targetUserId) {
      setMember(null);
      return;
    }
    if (member?.id === targetUserId) return;
    const fromLog = data?.items.find((e) => e.targetUser?.id === targetUserId)?.targetUser;
    if (fromLog) {
      setMember(fromLog);
      return;
    }
    if (!canOpenMembers) return;
    let cancelled = false;
    fetch(`/api/admin/users/${encodeURIComponent(targetUserId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { item?: MemberOption } | null) => {
        if (!cancelled && d?.item) setMember({ id: d.item.id, displayName: d.item.displayName, email: d.item.email });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [targetUserId, data, member, canOpenMembers]);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ page: String(page), perPage: "50" });
    if (adminId) params.set("adminId", adminId);
    if (action) params.set("action", action);
    if (targetUserId) params.set("targetUserId", targetUserId);
    if (q.trim()) params.set("q", q.trim());
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const res = await fetch(`/api/admin/audit-log?${params}`, { cache: "no-store" }).catch(() => null);
    if (!res || !res.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setData((await res.json()) as ListResponse);
    setLoading(false);
  }, [adminId, action, targetUserId, q, from, to, page]);

  useEffect(() => {
    // Typing in the search box waits a moment; every other filter loads at once.
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  useEffect(() => {
    setPage(1);
  }, [adminId, action, targetUserId, q, from, to]);

  const filterByMember = (m: MemberOption) => {
    setMember(m);
    setTargetUserId(m.id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const select =
    "h-11 pl-3 pr-9 rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-sm text-[color:var(--color-text)] focus:outline-none focus:border-[color:var(--color-brand)]";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header>
        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">Audit log</h1>
        <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)]">
          Every change the admin team makes to members, content, money, settings and access.
        </p>
      </header>

      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <Input
              type="search"
              aria-label="Search the log"
              placeholder="Search reasons, or a member's name or email…"
              value={q}
              maxLength={100}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {canOpenMembers && !targetUserId && <MemberPicker onPick={filterByMember} />}
        </div>

        <div className="flex flex-col lg:flex-row gap-2">
          <select aria-label="Admin" value={adminId} onChange={(e) => setAdminId(e.target.value)} className={select}>
            <option value="">Everyone on the team</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName}
              </option>
            ))}
          </select>
          <select aria-label="Action" value={action} onChange={(e) => setAction(e.target.value)} className={select}>
            <option value="">All actions</option>
            {(data?.actions ?? []).map((a) => (
              <option key={a} value={a}>
                {actionLabel(a)}
              </option>
            ))}
          </select>
          <div className="flex gap-2 items-center">
            <Input type="date" aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} />
            <span className="text-[12.5px] text-[color:var(--color-text-subtle)]">to</span>
            <Input type="date" aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        {targetUserId && (
          <div className="flex items-center gap-2 flex-wrap text-[13px]">
            <span className="inline-flex items-center gap-2 pl-3 pr-1 h-8 rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] font-medium">
              <span className="truncate max-w-[60vw]">
                Member: {member ? `${member.displayName} · ${member.email}` : "this member"}
              </span>
              <button
                type="button"
                aria-label="Clear the member filter"
                onClick={() => {
                  setTargetUserId("");
                  setMember(null);
                }}
                className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[color:var(--color-surface)]"
              >
                ×
              </button>
            </span>
            {canOpenMembers && (
              <Link
                href={`/admin/users/${encodeURIComponent(targetUserId)}`}
                className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
              >
                Open their page
              </Link>
            )}
          </div>
        )}
      </div>

      <Card>
        <CardBody className="p-0 overflow-hidden">
          {failed ? (
            <div className="text-center py-12 text-[13.5px] text-[color:var(--color-danger)]">
              Couldn&apos;t load the log.{" "}
              <button type="button" className="underline" onClick={load}>
                Try again
              </button>
            </div>
          ) : !loading && data?.items.length === 0 ? (
            <div className="text-center py-12 text-[13.5px] text-[color:var(--color-text-subtle)]">
              Nothing matches those filters.
            </div>
          ) : (
            <ol className="divide-y divide-[color:var(--color-border-soft)]">
              {data?.items.map((e) => {
                const details = metaSummary(e.meta);
                const target = e.targetUser;
                return (
                  <li key={e.id} className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4">
                    <time
                      dateTime={e.createdAt}
                      className="shrink-0 sm:w-40 text-[12px] text-[color:var(--color-text-subtle)] tabular-nums"
                    >
                      {new Date(e.createdAt).toLocaleString()}
                    </time>
                    <div className="min-w-0 flex-1 text-[13.5px]">
                      <p>
                        <span className="font-medium">
                          {e.admin ? (
                            canOpenAdmins ? (
                              <Link href={`/admin/admins/${e.admin.id}`} className="hover:text-[color:var(--color-brand)]">
                                {e.admin.displayName}
                              </Link>
                            ) : (
                              e.admin.displayName
                            )
                          ) : (
                            "Deleted admin"
                          )}
                        </span>{" "}
                        <span className="text-[color:var(--color-text-muted)]">·</span>{" "}
                        {e.action === "ADMIN_CHANGE" && typeof (e.meta as { what?: unknown } | null)?.what === "string"
                          ? (e.meta as { what: string }).what
                          : actionLabel(e.action)}
                        {target && (
                          <>
                            {" "}
                            <span className="text-[color:var(--color-text-muted)]">·</span>{" "}
                            <a
                              href={`/admin/audit-log?targetUserId=${encodeURIComponent(target.id)}`}
                              title={`Only show actions on ${target.displayName}`}
                              onClick={(ev) => {
                                if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
                                ev.preventDefault();
                                filterByMember(target);
                              }}
                              className="text-[color:var(--color-brand)] hover:underline"
                            >
                              {target.displayName}
                            </a>
                          </>
                        )}
                      </p>
                      {e.reason && (
                        <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">Reason: {e.reason}</p>
                      )}
                      {details && (
                        <p className="mt-0.5 text-[12px] text-[color:var(--color-text-subtle)] break-words">{details}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardBody>
      </Card>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <p className="text-[color:var(--color-text-muted)]">
            Page {data.page} of {data.totalPages} · {data.total.toLocaleString()} entries
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              disabled={page >= data.totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Pick a member to filter on. Needs members.view, so the page only
 * shows it to admins who have it; anyone can still filter by clicking
 * a member's name in the log.
 */
function MemberPicker({ onPick }: { onPick: (m: MemberOption) => void }) {
  const [text, setText] = useState("");
  const [options, setOptions] = useState<MemberOption[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const term = text.trim();
    if (term.length < 2) {
      setOptions([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      fetch(`/api/admin/users?${new URLSearchParams({ q: term, perPage: "8" })}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { items?: MemberOption[] } | null) => {
          if (!cancelled) setOptions(d?.items ?? []);
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [text]);

  return (
    <div className="relative sm:w-72">
      <Input
        aria-label="Filter by member"
        placeholder="Filter by member…"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && text.trim().length >= 2 && (
        <ul className="absolute z-20 mt-1 w-full max-h-72 overflow-auto rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] shadow-[var(--shadow-elevated)] py-1">
          {options.length === 0 ? (
            <li className="px-3 py-2 text-[12.5px] text-[color:var(--color-text-subtle)]">No members match.</li>
          ) : (
            options.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => {
                    onPick({ id: m.id, displayName: m.displayName, email: m.email });
                    setText("");
                    setOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-[color:var(--color-surface-hover)]"
                >
                  <span className="block text-[13px] font-medium truncate">{m.displayName}</span>
                  <span className="block text-[12px] text-[color:var(--color-text-muted)] truncate">{m.email}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
