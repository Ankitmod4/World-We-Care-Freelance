"use client";

/**
 * The group review queue (Admin → Groups).
 *
 * Decisions are made in the list, like campaigns: a reviewer goes down
 * the waiting ones and decides on each. "Read it" opens what the creator
 * wrote, the cover and who runs it, without leaving the list.
 *
 * Reject and Take down ask for a reason in a dialog. The creator reads
 * it, so the dialog says so. The category can be corrected on approval:
 * it's the member's guess, and it decides where the group is browsed.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { GroupStatus } from "@prisma/client";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { cn } from "@/lib/utils";
import type { AdminGroupDetail, AdminGroupRow, GroupDecision } from "@/lib/groups-admin";
import { Pill, ReasonModal, When, useToast, type ReasonRequest } from "../confessions/shared";
import { postJson } from "../cavalry/shared";

type Filter = GroupStatus | "ALL";
type ListData = { groups: AdminGroupRow[]; counts: Partial<Record<GroupStatus, number>> };
type Category = { id: string; name: string; emoji: string | null };

const MIN_REASON = 10;

export function AdminGroupsClient({
  initialStatus,
  initial,
  categories,
}: {
  initialStatus: Filter;
  initial: ListData;
  categories: Category[];
}) {
  const t = useT();
  const toast = useToast();
  const [status, setStatus] = useState<Filter>(initialStatus);
  const [q, setQ] = useState("");
  const [data, setData] = useState<ListData | null>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [modal, setModal] = useState<ReasonRequest | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, AdminGroupDetail | "loading" | "error">>({});
  const [category, setCategory] = useState<Record<string, string>>({});
  const first = useRef(true);

  const FILTERS: Array<{ value: Filter; label: string }> = [
    { value: "PENDING", label: t("admin.groups.filter.pending", "Waiting") },
    { value: "APPROVED", label: t("admin.groups.filter.approved", "Live") },
    { value: "REJECTED", label: t("admin.groups.filter.rejected", "Rejected") },
    { value: "REMOVED", label: t("admin.groups.filter.removed", "Taken down") },
    { value: "ALL", label: t("admin.groups.filter.all", "All") },
  ];
  const STATUS_LABEL: Record<GroupStatus, string> = {
    PENDING: t("admin.groups.status.pending", "Waiting"),
    APPROVED: t("admin.groups.status.approved", "Live"),
    REJECTED: t("admin.groups.status.rejected", "Rejected"),
    REMOVED: t("admin.groups.status.removed", "Taken down"),
  };
  const STATUS_TONE = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", REMOVED: "neutral" } as const;

  const load = useCallback(async () => {
    setData(null);
    const res = await fetch(`/api/admin/groups?status=${status}&q=${encodeURIComponent(q.trim())}`, { cache: "no-store" }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as ListData | null;
    setData(d && Array.isArray(d.groups) ? d : { groups: [], counts: {} });
  }, [status, q]);

  // The server rendered the first view; reload when the filter or search changes.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => void load(), q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  const pickFilter = (f: Filter) => {
    setStatus(f);
    setOpenId(null);
    // Keep the address in step, so a refresh or a shared link lands on the same list.
    window.history.replaceState(null, "", `/admin/groups?status=${f}`);
  };

  const toggle = async (id: string) => {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    setOpenId(id);
    if (detail[id] && detail[id] !== "error") return;
    setDetail((d) => ({ ...d, [id]: "loading" }));
    const res = await fetch(`/api/admin/groups/${id}`, { cache: "no-store" }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as { group?: AdminGroupDetail } | null;
    setDetail((x) => ({ ...x, [id]: res?.ok && d?.group ? d.group : "error" }));
  };

  const failed = t("admin.groups.failed", "That didn't work. Try again.");

  const decide = async (g: AdminGroupRow, action: GroupDecision, reason?: string): Promise<string | null> => {
    setBusy(g.id);
    const r = await postJson<{ status: GroupStatus }>(
      `/api/admin/groups/${g.id}/review`,
      { action, reason, categoryId: category[g.id] ?? g.category?.id ?? null },
      failed,
    );
    setBusy(null);
    if (!r.ok) {
      if (!reason) toast.push(false, r.error);
      return r.error;
    }
    toast.push(
      true,
      {
        approve: t("admin.groups.approvedToast", "Approved. The creator has been told."),
        reject: t("admin.groups.rejectedToast", "Rejected. The creator can read your reason."),
        remove: t("admin.groups.removedToast", "Taken down. Its chat is read-only now."),
        restore: t("admin.groups.restoredToast", "Restored, with its chat."),
      }[action],
    );
    setModal(null);
    void load();
    return null;
  };

  const askReason = (g: AdminGroupRow, action: "reject" | "remove") =>
    setModal(
      action === "reject"
        ? {
            title: t("admin.groups.rejectTitle", "Reject \"{name}\"", { name: g.name }),
            intro: t("admin.groups.rejectIntro", "The creator reads this on their group's page and in a notification. Say what to change if they could try again."),
            label: t("admin.groups.reason", "Reason"),
            minLength: MIN_REASON,
            confirmLabel: t("admin.groups.reject", "Reject"),
            danger: true,
            submit: (reason) => decide(g, "reject", reason),
          }
        : {
            title: t("admin.groups.removeTitle", "Take down \"{name}\"", { name: g.name }),
            intro: t("admin.groups.removeIntro", "Nobody can open the group, and its chat becomes read-only. Its {n} members are told it's gone; the creator also gets your reason.", { n: g.memberCount }),
            warning: t("admin.groups.removeWarning", "Nothing is deleted. You can restore it from \"Taken down\"."),
            label: t("admin.groups.reason", "Reason"),
            minLength: MIN_REASON,
            confirmLabel: t("admin.groups.remove", "Take down"),
            danger: true,
            submit: (reason) => decide(g, "remove", reason),
          },
    );

  const counts = data?.counts ?? initial.counts;
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <div className="space-y-5 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">{t("admin.groups.title", "Groups")}</h1>
          <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
            {t(
              "admin.groups.intro",
              "Members create groups around a cause. A new group stays private to its creator until it's approved here; then anyone can find it and join, and it gets its own chat.",
            )}
          </p>
        </div>
        <Link href="/admin/groups/categories">
          <Button variant="secondary" size="sm">
            {t("admin.groups.categories", "Categories")}
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => {
          const n = f.value === "ALL" ? total : counts[f.value] ?? 0;
          return (
            <button
              key={f.value}
              type="button"
              onClick={() => pickFilter(f.value)}
              aria-pressed={status === f.value}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors",
                status === f.value
                  ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
                  : "border border-[color:var(--color-border-soft)] text-[color:var(--color-text-muted)] hover:border-[color:var(--color-brand)]",
              )}
            >
              {f.label}
              <span className={cn("tabular-nums text-[12px]", status === f.value ? "opacity-80" : "text-[color:var(--color-text-subtle)]")}>{n}</span>
            </button>
          );
        })}
        <div className="ml-auto w-full sm:w-64">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("admin.groups.search", "Search by name or creator")}
            aria-label={t("admin.groups.search", "Search by name or creator")}
          />
        </div>
      </div>

      {data === null ? (
        <p className="text-[13.5px] text-[color:var(--color-text-muted)]">{t("admin.groups.loading", "Loading…")}</p>
      ) : data.groups.length === 0 ? (
        <Card>
          <CardBody className="p-10 text-center">
            <p className="text-[15px] font-medium">
              {q.trim()
                ? t("admin.groups.noMatch", "No groups match that")
                : status === "PENDING"
                  ? t("admin.groups.emptyPending", "Nothing waiting for review")
                  : t("admin.groups.empty", "Nothing here")}
            </p>
            <p className="mt-1 text-[13.5px] text-[color:var(--color-text-muted)]">
              {status === "PENDING"
                ? t("admin.groups.emptyPendingSub", "New groups from members land here.")
                : t("admin.groups.emptySub", "Try another filter.")}
            </p>
          </CardBody>
        </Card>
      ) : (
        <ul className="space-y-3">
          {data.groups.map((g) => {
            const open = openId === g.id;
            const canPick = g.status === "PENDING" || g.status === "REJECTED";
            return (
              <li key={g.id}>
                <Card>
                  <CardBody className="p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <div
                        className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[color:var(--color-surface-muted)] text-[22px]"
                        style={!g.coverUrl && g.category?.color ? { backgroundColor: `${g.category.color}1f` } : undefined}
                        aria-hidden
                      >
                        {g.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={g.coverUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          (g.category?.emoji ?? "👥")
                        )}
                      </div>

                      <div className="min-w-0 flex-1 basis-[240px]">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="text-[15.5px] font-semibold leading-snug break-words">{g.name}</span>
                          <Pill tone={STATUS_TONE[g.status]} dot>
                            {STATUS_LABEL[g.status]}
                          </Pill>
                        </p>
                        {g.tagline && <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)] break-words">{g.tagline}</p>}
                        <p className="mt-1 text-[12px] text-[color:var(--color-text-subtle)]">
                          {g.creatorUserId ? (
                            <Link href={`/admin/users/${g.creatorUserId}`} className="hover:text-[color:var(--color-brand)] hover:underline">
                              {g.creatorNameSnapshot}
                            </Link>
                          ) : (
                            g.creatorNameSnapshot
                          )}
                          {" · "}
                          <When iso={g.createdAt} />
                          {" · "}
                          <span className="tabular-nums">
                            {g.memberCount === 1
                              ? t("admin.groups.oneMember", "1 member")
                              : t("admin.groups.members", "{count} members", { count: g.memberCount })}
                          </span>
                          {g.category ? ` · ${g.category.emoji ? `${g.category.emoji} ` : ""}${g.category.name}` : ""}
                        </p>
                        {(g.status === "REJECTED" || g.status === "REMOVED") && g.rejectionReason && (
                          <p className="mt-1.5 rounded-lg bg-[color:var(--color-surface-muted)] px-2.5 py-1.5 text-[12.5px] text-[color:var(--color-text-muted)] break-words">
                            <span className="font-medium">{t("admin.groups.reasonGiven", "Reason given:")}</span> {g.rejectionReason}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => void toggle(g.id)}
                          aria-expanded={open}
                          className="mt-2 text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                        >
                          {open ? t("admin.groups.hide", "Hide") : t("admin.groups.read", "Read it: what it's for, the cover and who runs it")}
                        </button>
                      </div>

                      <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                        {canPick && (
                          <select
                            value={category[g.id] ?? g.category?.id ?? ""}
                            onChange={(e) => setCategory((c) => ({ ...c, [g.id]: e.target.value }))}
                            aria-label={t("admin.groups.category", "Category")}
                            className="h-9 max-w-[240px] rounded-lg border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] pl-2 pr-7 text-[12.5px] outline-none"
                          >
                            {!g.category && <option value="">{t("admin.groups.noCategory", "No category")}</option>}
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.emoji ? `${c.emoji} ` : ""}
                                {c.name}
                              </option>
                            ))}
                          </select>
                        )}
                        {canPick && (
                          <Button size="sm" loading={busy === g.id} onClick={() => void decide(g, "approve")}>
                            {t("admin.groups.approve", "Approve")}
                          </Button>
                        )}
                        {g.status === "PENDING" && (
                          <Button size="sm" variant="secondary" disabled={busy === g.id} onClick={() => askReason(g, "reject")}>
                            {t("admin.groups.reject", "Reject")}
                          </Button>
                        )}
                        {g.status === "APPROVED" && (
                          <Button size="sm" variant="secondary" disabled={busy === g.id} onClick={() => askReason(g, "remove")}>
                            {t("admin.groups.remove", "Take down")}
                          </Button>
                        )}
                        {g.status === "REMOVED" && (
                          <Button size="sm" loading={busy === g.id} onClick={() => void decide(g, "restore")}>
                            {t("admin.groups.restore", "Restore")}
                          </Button>
                        )}
                      </div>
                    </div>

                    {open && <Detail state={detail[g.id]} reviewedAt={g.reviewedAt} />}
                  </CardBody>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ReasonModal request={modal} onClose={() => setModal(null)} />
      {toast.node}
    </div>
  );
}

/** What the creator wrote, the cover, the people running it and what's in it. Read-only. */
function Detail({ state, reviewedAt }: { state: AdminGroupDetail | "loading" | "error" | undefined; reviewedAt: string | null }) {
  const t = useT();
  const box = "mt-3 border-t border-[color:var(--color-border-soft)] pt-3";
  if (!state || state === "loading") return <p className={cn(box, "text-[12.5px] text-[color:var(--color-text-subtle)]")}>{t("admin.groups.loading", "Loading…")}</p>;
  if (state === "error") return <p className={cn(box, "text-[12.5px] text-[color:var(--color-danger)]")}>{t("admin.groups.loadFailed", "Couldn't load it. Try again.")}</p>;

  const ROLE: Record<string, string> = {
    OWNER: t("admin.groups.role.owner", "Creator"),
    MODERATOR: t("admin.groups.role.moderator", "Moderator"),
  };
  const facts: Array<[string, string]> = [
    [t("admin.groups.fact.petitions", "Petitions posted"), String(state.petitions)],
    [t("admin.groups.fact.backed", "Backed by the group"), String(state.backedPetitions)],
    [t("admin.groups.fact.missions", "Missions"), String(state.missions)],
    [t("admin.groups.fact.removedMembers", "Members removed by the group"), String(state.removedMembers)],
    [t("admin.groups.fact.otherGroups", "Other groups by the creator"), String(state.otherGroupsByCreator)],
  ];
  if (state.country) facts.unshift([t("admin.groups.fact.country", "Country"), `${state.country.emojiFlag ? `${state.country.emojiFlag} ` : ""}${state.country.name}`]);

  return (
    <div className={cn(box, "grid gap-4 md:grid-cols-[minmax(0,1fr)_260px]")}>
      <div className="min-w-0 space-y-3">
        {state.coverUrl && (
          <a href={state.coverUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-[color:var(--color-border-soft)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={state.coverUrl} alt={t("admin.groups.cover", "Cover")} className="max-h-56 w-full object-cover" />
          </a>
        )}
        {/* Plain text: exactly what was typed. */}
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-[color:var(--color-surface-muted)] p-3 font-sans text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
          {state.about}
        </pre>
      </div>
      <div className="space-y-3 text-[12.5px]">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--color-text-subtle)]">{t("admin.groups.team", "Runs it")}</p>
          <ul className="space-y-1">
            {state.team.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <Link href={`/admin/users/${m.id}`} className="truncate font-medium hover:text-[color:var(--color-brand)] hover:underline">
                  {m.name}
                </Link>
                <span className="shrink-0 text-[color:var(--color-text-subtle)]">{ROLE[m.role] ?? m.role}</span>
              </li>
            ))}
          </ul>
        </div>
        <dl className="space-y-1">
          {facts.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-[color:var(--color-text-muted)]">{k}</dt>
              <dd className="tabular-nums font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {reviewedAt && (
          <p className="text-[color:var(--color-text-subtle)]">
            {state.reviewedBy
              ? t("admin.groups.reviewedBy", "Last decided by {name}", { name: state.reviewedBy })
              : t("admin.groups.reviewed", "Last decided")}
            {" · "}
            <When iso={reviewedAt} withTime />
          </p>
        )}
      </div>
    </div>
  );
}
