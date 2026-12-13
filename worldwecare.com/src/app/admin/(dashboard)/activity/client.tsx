"use client";

/**
 * Unusual activity: members whose recent activity looks unusual, the
 * highest score first. Tabs for open / reviewed / all, "Check now",
 * and per member "Mark reviewed" (with an optional note) or "Reopen".
 * Nothing is done to a member from here: the team acts from their page.
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Img } from "@/components/ui/img";
import { useT } from "@/components/site/locale-context";
import { useCanOpen } from "@/components/admin/admin-access";
import { serverText } from "@/lib/i18n-core";
import { cn } from "@/lib/utils";
import { Pill, ReasonModal, When, useToast, type ReasonRequest } from "../confessions/shared";
import {
  SIGNAL_KINDS,
  pointsText,
  ruleText,
  signalText,
  type Flag,
  type ListResponse,
  type ScanResponse,
} from "./labels";

export type StatusTab = "OPEN" | "REVIEWED" | "ALL";
const TABS: readonly StatusTab[] = ["OPEN", "REVIEWED", "ALL"];

type T = ReturnType<typeof useT>;

export function ActivityClient({ initialStatus, initialPage }: { initialStatus: StatusTab; initialPage: number }) {
  const t = useT();
  const toast = useToast();
  const canOpen = useCanOpen();
  const canOpenMembers = canOpen("/admin/users");

  const [status, setStatus] = useState<StatusTab>(initialStatus);
  const [page, setPage] = useState(initialPage);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [reopening, setReopening] = useState<string | null>(null);
  const [reviewRequest, setReviewRequest] = useState<ReasonRequest | null>(null);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ status, page: String(page) });
    const res = await fetch(`/api/admin/activity?${params}`, { cache: "no-store" }).catch(() => null);
    if (seq !== loadSeq.current) return;
    if (!res?.ok) {
      setFailed(true);
      setLoading(false);
      return;
    }
    const d = (await res.json()) as ListResponse;
    if (seq !== loadSeq.current) return;
    setData(d);
    setLoading(false);
    // Keep the tab and page in the address so Back from a member returns here.
    const shown = new URLSearchParams();
    if (status !== "OPEN") shown.set("status", status);
    if (page > 1) shown.set("page", String(page));
    const qs = shown.toString();
    window.history.replaceState(window.history.state, "", qs ? `?${qs}` : window.location.pathname);
  }, [status, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const scan = async () => {
    setScanning(true);
    const res = await fetch("/api/admin/activity/scan", { method: "POST" }).catch(() => null);
    setScanning(false);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      toast.push(false, serverText(t, d?.error) || t("admin.activity.scanFailed", "Couldn't check right now. Try again."));
      return;
    }
    const d = (await res.json()) as ScanResponse;
    toast.push(
      true,
      t("admin.activity.scanDone", "Checked. {flagged} flagged, {newlyOpen} new, {cleared} cleared.", {
        flagged: d.flagged.toLocaleString(),
        newlyOpen: d.newlyOpen.toLocaleString(),
        cleared: d.cleared.toLocaleString(),
      }),
    );
    await load();
  };

  /** POST a review or reopen; resolves to an error to show, or null. */
  const act = async (flag: Flag, action: "review" | "reopen", note?: string): Promise<string | null> => {
    const res = await fetch(`/api/admin/activity/${encodeURIComponent(flag.id)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...(note && { note }) }),
    }).catch(() => null);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      return serverText(t, d?.error) || t("admin.activity.actionFailed", "That didn't work. Try again.");
    }
    return null;
  };

  const askReview = (flag: Flag) =>
    setReviewRequest({
      title: t("admin.activity.reviewTitle", "Mark {name} reviewed?", { name: flag.user.displayName }),
      intro: t(
        "admin.activity.reviewIntro",
        "It moves to Reviewed and stays there unless their score goes higher. Nothing happens to the member.",
      ),
      label: t("admin.activity.reviewNote", "Note for the team"),
      minLength: 0,
      confirmLabel: t("admin.activity.markReviewed", "Mark reviewed"),
      submit: async (note) => {
        const err = await act(flag, "review", note);
        if (err) return err;
        setReviewRequest(null);
        toast.push(true, t("admin.activity.reviewedToast", "Marked reviewed."));
        await load();
        return null;
      },
    });

  const reopen = async (flag: Flag) => {
    setReopening(flag.id);
    const err = await act(flag, "reopen");
    setReopening(null);
    if (err) {
      toast.push(false, err);
      return;
    }
    toast.push(true, t("admin.activity.reopenedToast", "Reopened."));
    await load();
  };

  const change = (fn: () => void) => {
    fn();
    setPage(1);
  };

  const counts = data?.counts ?? { OPEN: 0, REVIEWED: 0 };
  const tabCount: Record<StatusTab, number> = { OPEN: counts.OPEN, REVIEWED: counts.REVIEWED, ALL: counts.OPEN + counts.REVIEWED };
  const tabLabel: Record<StatusTab, string> = {
    OPEN: t("admin.activity.tabOpen", "Open"),
    REVIEWED: t("admin.activity.tabReviewed", "Reviewed"),
    ALL: t("admin.activity.tabAll", "All"),
  };
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1;

  return (
    <div className="space-y-6 max-w-5xl">
      <header className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-6">
        <div className="flex-1 min-w-0">
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
            {t("admin.activity.title", "Unusual activity")}
          </h1>
          <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
            {t(
              "admin.activity.intro",
              "Members whose recent activity looks unusual. Nothing happens to them automatically: look at their activity and act from their page.",
            )}
          </p>
        </div>
        <div className="flex flex-col sm:items-end gap-1 shrink-0">
          <Button variant="secondary" size="sm" loading={scanning} onClick={() => void scan()}>
            {t("admin.activity.checkNow", "Check now")}
          </Button>
          {data && (
            <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
              {data.lastScanAt ? (
                <>
                  {t("admin.activity.lastChecked", "Last checked")} <When iso={data.lastScanAt} withTime />
                </>
              ) : (
                t("admin.activity.notCheckedYet", "Checked every hour. Not checked since the server last restarted.")
              )}
            </p>
          )}
        </div>
      </header>

      {data && <HowItWorks t={t} data={data} />}

      <div className="flex gap-1.5 flex-wrap" role="group" aria-label={t("admin.activity.statusFilter", "Status")}>
        {TABS.map((s) => (
          <Tab key={s} active={status === s} onClick={() => change(() => setStatus(s))}>
            {tabLabel[s]}
            {data && <span className="ml-1.5 tabular-nums opacity-80">{tabCount[s].toLocaleString()}</span>}
          </Tab>
        ))}
      </div>

      {failed ? (
        <Card>
          <CardBody className="text-center py-12 text-[13.5px] text-[color:var(--color-danger)]">
            {t("admin.activity.loadFailed", "Couldn't load the list.")}{" "}
            <button type="button" className="underline" onClick={() => void load()}>
              {t("admin.activity.retry", "Try again")}
            </button>
          </CardBody>
        </Card>
      ) : data === null ? (
        <p className="text-[13px] text-[color:var(--color-text-subtle)]">{t("common.loading", "Loading…")}</p>
      ) : data.items.length === 0 ? (
        <Card>
          <CardBody className="text-center py-14 px-4">
            <p className="text-[15px] font-medium">
              {status === "REVIEWED"
                ? t("admin.activity.noneReviewed", "Nothing reviewed yet.")
                : t("admin.activity.empty", "Nothing unusual right now.")}
            </p>
          </CardBody>
        </Card>
      ) : (
        <Card className={cn("overflow-hidden transition-opacity", loading && "opacity-60")}>
          <ul className="divide-y divide-[color:var(--color-border-soft)]">
            {data.items.map((f) => (
              <FlagRow
                key={f.id}
                flag={f}
                t={t}
                showStatus={status === "ALL"}
                canOpenMembers={canOpenMembers}
                reopening={reopening === f.id}
                onReview={() => askReview(f)}
                onReopen={() => void reopen(f)}
              />
            ))}
          </ul>
        </Card>
      )}

      {data && totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <p className="text-[color:var(--color-text-muted)]">
            {t("admin.activity.pageOf", "Page {page} of {pages} · {total} total", {
              page: data.page,
              pages: totalPages,
              total: data.total.toLocaleString(),
            })}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              {t("admin.activity.previous", "Previous")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              {t("admin.activity.next", "Next")}
            </Button>
          </div>
        </div>
      )}

      <ReasonModal request={reviewRequest} onClose={() => setReviewRequest(null)} />
      {toast.node}
    </div>
  );
}

function FlagRow({
  flag: f,
  t,
  showStatus,
  canOpenMembers,
  reopening,
  onReview,
  onReopen,
}: {
  flag: Flag;
  t: T;
  showStatus: boolean;
  canOpenMembers: boolean;
  reopening: boolean;
  onReview: () => void;
  onReopen: () => void;
}) {
  const memberHref = `/admin/users/${encodeURIComponent(f.user.id)}`;
  const name = canOpenMembers ? (
    <Link href={memberHref} className="font-medium hover:text-[color:var(--color-brand)] transition-colors">
      {f.user.displayName}
    </Link>
  ) : (
    <span className="font-medium">{f.user.displayName}</span>
  );

  return (
    <li className="px-4 sm:px-5 py-4">
      <div className="flex items-start gap-3">
        <Avatar name={f.user.displayName} url={f.user.avatarUrl} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-[14px] min-w-0 truncate">{name}</p>
            {showStatus && (
              <Pill tone={f.status === "OPEN" ? "warning" : "neutral"} dot>
                {f.status === "OPEN" ? t("admin.activity.statusOpen", "Open") : t("admin.activity.statusReviewed", "Reviewed")}
              </Pill>
            )}
            {f.user.suspendedUntil && (
              <Pill tone="warning">
                {t("admin.activity.suspendedUntil", "Suspended until")} <When iso={f.user.suspendedUntil} withTime />
              </Pill>
            )}
            {!f.user.isActive && <Pill>{t("admin.activity.deactivated", "Deactivated")}</Pill>}
          </div>
          <p className="text-[12.5px] text-[color:var(--color-text-muted)] truncate">{f.user.email}</p>
          <p className="mt-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
            {t("admin.activity.joined", "Joined")} <When iso={f.user.createdAt} />
            {" · "}
            {f.user.lastLoginAt ? (
              <>
                {t("admin.activity.lastSignIn", "Last signed in")} <When iso={f.user.lastLoginAt} withTime />
              </>
            ) : (
              t("admin.activity.neverSignedIn", "Never signed in")
            )}
            {" · "}
            {t("admin.activity.firstNoticed", "First noticed")} <When iso={f.firstSeenAt} />
          </p>
        </div>
        <Score t={t} score={f.score} />
      </div>

      <div className="mt-3 sm:pl-12">
        <SignalList t={t} flag={f} />

        {f.status === "REVIEWED" && (
          <p className="mt-2 text-[12px] text-[color:var(--color-text-subtle)] break-words">
            {t("admin.activity.reviewedBy", "Reviewed by {name}", { name: f.reviewedBy ?? t("admin.activity.anAdmin", "an admin") })}
            {f.reviewedAt && (
              <>
                {" · "}
                <When iso={f.reviewedAt} withTime />
              </>
            )}
            {f.reviewNote && (
              <span className="block mt-1 border-l-2 border-[color:var(--color-border)] pl-3 italic text-[color:var(--color-text-muted)] whitespace-pre-wrap">
                “{f.reviewNote}”
              </span>
            )}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {canOpenMembers && (
            <Link href={memberHref} className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline">
              {t("admin.activity.openMember", "Open their page")}
            </Link>
          )}
          <span className="flex-1" />
          {f.status === "OPEN" ? (
            <Button size="sm" variant="secondary" onClick={onReview}>
              {t("admin.activity.markReviewed", "Mark reviewed")}
            </Button>
          ) : (
            <Button size="sm" variant="ghost" loading={reopening} onClick={onReopen}>
              {t("admin.activity.reopen", "Reopen")}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

/** The signals as sentences, each with the points it adds. Also used on a member's page. */
export function SignalList({ t, flag }: { t: T; flag: Flag }) {
  return (
    <ul className="space-y-1">
      {flag.signals.map((s) => (
        <li key={s.kind} className="flex items-start gap-2 text-[13px]">
          <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--color-warning)]" />
          <span className="min-w-0 flex-1">{signalText(t, s)}</span>
          <span className="shrink-0 text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">{pointsText(t, s.weight)}</span>
        </li>
      ))}
    </ul>
  );
}

function Score({ t, score }: { t: T; score: number }) {
  const high = score >= 5;
  return (
    <div
      className={cn(
        "shrink-0 rounded-[12px] px-2.5 py-1.5 text-center min-w-[56px]",
        high
          ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
          : "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
      )}
      title={t("admin.activity.scoreHint", "The points from every signal added up. Higher scores come first.")}
    >
      <p className="text-[17px] font-semibold leading-none tabular-nums">{score.toLocaleString()}</p>
      <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.06em]">{t("admin.activity.score", "Score")}</p>
    </div>
  );
}

function HowItWorks({ t, data }: { t: T; data: ListResponse }) {
  return (
    <details className="group rounded-[14px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)]">
      <summary className="cursor-pointer select-none list-none px-4 py-3 flex items-center gap-2 text-[13.5px] font-medium">
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden
          className="transition-transform group-open:rotate-90 text-[color:var(--color-text-subtle)]"
        >
          <path d="M4.5 2.5L8 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t("admin.activity.howTitle", "How this works")}
      </summary>
      <div className="px-4 pb-4 space-y-3 text-[13px] text-[color:var(--color-text-muted)]">
        <p>
          {t(
            "admin.activity.howIntro",
            "Every hour, and when you press Check now, we look at recent activity. A member is listed when any of these is true:",
          )}
        </p>
        <ul className="space-y-1.5">
          {SIGNAL_KINDS.filter((k) => data.rules[k]).map((k) => (
            <li key={k} className="flex items-start gap-2">
              <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--color-text-subtle)]" />
              <span className="min-w-0 flex-1">{ruleText(t, k, data.rules[k])}</span>
              <span className="shrink-0 text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                {pointsText(t, data.rules[k].weight)}
              </span>
            </li>
          ))}
        </ul>
        <p>
          {t(
            "admin.activity.howScore",
            "Each one adds points to their score, and the highest scores come first. Being reported adds a point more for every 3 more members who report them.",
          )}
        </p>
        <p>
          {t(
            "admin.activity.howReview",
            "Marking a member reviewed moves them to Reviewed. If their score goes higher later, they open again and the team is told. When everything goes quiet they drop off the list, unless someone reviewed them.",
          )}
        </p>
      </div>
    </details>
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

function Avatar({ name, url }: { name: string; url: string | null }) {
  const initials = name
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div className="h-9 w-9 shrink-0 rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] text-[12.5px] flex items-center justify-center overflow-hidden">
      {url ? <Img src={url} alt="" className="w-full h-full object-cover" /> : <span className="font-semibold">{initials || "?"}</span>}
    </div>
  );
}
