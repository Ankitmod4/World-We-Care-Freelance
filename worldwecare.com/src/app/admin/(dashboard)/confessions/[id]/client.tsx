"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Img } from "@/components/ui/img";
import { VideoPlayer } from "@/components/ui/video-player";
import { useT } from "@/components/site/locale-context";
import { useCanOpen } from "@/components/admin/admin-access";
import { cn } from "@/lib/utils";
import {
  Pill,
  ReasonModal,
  ReportCard,
  SectionTitle,
  StatusPill,
  When,
  confessionAdminLabels,
  useToast,
  type AdminComment,
  type AdminDetail,
  type ConfessionAdminLabels,
  type Decision,
  type ReasonRequest,
  type Revealed,
} from "../shared";

type T = ReturnType<typeof useT>;
type Target = { type: "CONFESSION" | "COMMENT"; id: string };
type Result<D> = { ok: true; data: D } | { ok: false; error: string; status: number };

const DECISION_VARIANT: Record<Decision, "primary" | "secondary" | "danger"> = {
  approve: "primary",
  restore: "primary",
  reject: "secondary",
  remove: "danger",
};

/**
 * One confession, for the moderator.
 *
 * Left: the confession, its reports, its comments, the history. Right:
 * the decision and the author.
 *
 * WHO WROTE IT. An anonymous author is never in the page. Once the
 * confession (or one comment) has been reported, "Look up the author"
 * asks for a reason, and the server writes that to the audit log and
 * to the history below before it answers. The answer lives in this
 * page's memory only: reload and it is gone, and looking again is
 * logged again. Blocking works without looking anyone up.
 */
export function ConfessionDetailClient({ initial }: { initial: AdminDetail }) {
  const t = useT();
  const L = confessionAdminLabels(t);
  const canOpen = useCanOpen();
  const toast = useToast();
  const [detail, setDetail] = useState(initial);
  const [modal, setModal] = useState<ReasonRequest | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, Revealed>>({});

  const { item } = detail;
  const failed = t("confess.admin.failed", "That didn't work. Try again.");

  const reload = useCallback(async () => {
    const res = await fetch(`/api/admin/confessions/${item.id}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setDetail((await res.json()) as AdminDetail);
  }, [item.id]);

  const post = async <D,>(url: string, body: unknown): Promise<Result<D>> => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as (D & { error?: string }) | undefined;
    if (!res?.ok || !d) return { ok: false, error: d?.error ?? failed, status: res?.status ?? 0 };
    return { ok: true, data: d };
  };

  /** A failed write: say why, and when someone else got there first, show the page as it is now. */
  const failedWith = async (r: { error: string; status: number }) => {
    if (r.status === 409) await reload();
    return r.error;
  };

  /* ── decisions ── */

  const decide = async (decision: Decision, reason?: string): Promise<string | null> => {
    const r = await post<AdminDetail>(`/api/admin/confessions/${item.id}/decision`, { decision, ...(reason && { reason }) });
    if (!r.ok) return failedWith(r);
    setDetail(r.data);
    toast.push(true, L.decisions[decision].done);
    return null;
  };

  const startDecision = (d: Decision) => {
    if (d === "approve" || d === "restore") {
      setBusy(d);
      void decide(d).then((err) => {
        setBusy(null);
        if (err) toast.push(false, err);
      });
      return;
    }
    setModal(
      d === "remove"
        ? {
            title: L.decisions.remove.label,
            intro: t("confess.admin.removeIntro", "It comes off the wall and its open reports close. The author is told, with your reason."),
            label: t("confess.admin.reasonForAuthor", "Reason (the author reads this)"),
            minLength: 5,
            confirmLabel: L.decisions.remove.label,
            danger: true,
            submit: async (reason) => {
              const err = await decide("remove", reason);
              if (!err) setModal(null);
              return err;
            },
          }
        : {
            title: L.decisions.reject.label,
            intro: t("confess.admin.rejectIntro", "It stays off the wall. The author is told, with your reason if you give one."),
            label: t("confess.admin.reasonForAuthor", "Reason (the author reads this)"),
            minLength: 0,
            confirmLabel: L.decisions.reject.label,
            danger: true,
            submit: async (reason) => {
              const err = await decide("reject", reason);
              if (!err) setModal(null);
              return err;
            },
          },
    );
  };

  /* ── comments ── */

  const removeComment = (c: AdminComment) =>
    setModal({
      title: t("confess.admin.removeComment", "Remove comment"),
      intro: t("confess.admin.removeCommentIntro", "It disappears from the wall and its open reports close."),
      label: t("confess.admin.reason", "Reason"),
      minLength: 5,
      confirmLabel: t("confess.admin.removeCommentConfirm", "Remove"),
      danger: true,
      submit: async (reason) => {
        const r = await post<AdminDetail>(`/api/admin/confessions/comments/${c.id}`, { action: "remove", reason });
        if (!r.ok) return failedWith(r);
        setDetail(r.data);
        setModal(null);
        toast.push(true, t("confess.admin.commentRemoved", "Comment removed."));
        return null;
      },
    });

  const restoreComment = async (c: AdminComment) => {
    setBusy(`restore:${c.id}`);
    const r = await post<AdminDetail>(`/api/admin/confessions/comments/${c.id}`, { action: "restore" });
    setBusy(null);
    if (!r.ok) {
      toast.push(false, await failedWith(r));
      return;
    }
    setDetail(r.data);
    toast.push(true, t("confess.admin.commentRestored", "Comment put back."));
  };

  /* ── the author ── */

  const reveal = (target: Target) =>
    setModal({
      title: t("confess.admin.revealTitle", "Look up who wrote it"),
      warning: t(
        "confess.admin.revealWarning",
        "This is recorded in the audit log with your name and your reason, and it shows in this confession's history for every moderator. Only do it for serious misuse.",
      ),
      label: t("confess.admin.revealReason", "Why do you need to know?"),
      minLength: 10,
      confirmLabel: t("confess.admin.revealConfirm", "Look up the author"),
      danger: true,
      submit: async (reason) => {
        const r = await post<{ author: Revealed }>("/api/admin/confessions/reveal", {
          targetType: target.type,
          targetId: target.id,
          reason,
        });
        if (!r.ok) return r.error;
        setRevealed((m) => ({ ...m, [`${target.type}:${target.id}`]: r.data.author }));
        setModal(null);
        await reload();
        return null;
      },
    });

  const setBlocked = (blocked: boolean) =>
    setModal({
      title: blocked
        ? t("confess.admin.blockTitle", "Block the author from the wall")
        : t("confess.admin.unblockTitle", "Let the author back on the wall"),
      intro: blocked
        ? t(
            "confess.admin.blockIntro",
            "They won't be able to post confessions or comment on the wall. You still won't see who they are. They are told, with your reason.",
          )
        : t("confess.admin.unblockIntro", "They will be able to post and comment on the wall again."),
      label: t("confess.admin.reason", "Reason"),
      minLength: blocked ? 5 : 0,
      confirmLabel: blocked ? t("confess.admin.block", "Block") : t("confess.admin.unblock", "Let them back"),
      danger: blocked,
      submit: async (reason) => {
        const r = await post<{ blocked: boolean }>("/api/admin/confessions/block", {
          targetType: "CONFESSION",
          targetId: item.id,
          blocked,
          ...(reason && { reason }),
        });
        if (!r.ok) return r.error;
        setModal(null);
        await reload();
        toast.push(
          true,
          r.data.blocked
            ? t("confess.admin.blocked", "Blocked from the wall.")
            : t("confess.admin.unblocked", "Allowed back on the wall."),
        );
        return null;
      },
    });

  /* ── shaping ── */

  const reports = useMemo(
    () => [...detail.reports].sort((a, b) => Number(b.status === "OPEN") - Number(a.status === "OPEN")),
    [detail.reports],
  );
  const openReportCount = detail.reports.filter((r) => r.status === "OPEN").length;
  const thread = useMemo(() => {
    const ids = new Set(detail.comments.map((c) => c.id));
    const children = new Map<string | null, AdminComment[]>();
    for (const c of detail.comments) {
      // A reply whose parent is gone sits at the top level rather than vanishing.
      const parent = c.parentId && ids.has(c.parentId) ? c.parentId : null;
      children.set(parent, [...(children.get(parent) ?? []), c]);
    }
    return children;
  }, [detail.comments]);
  const commentText = useMemo(() => new Map(detail.comments.map((c) => [c.id, c.body])), [detail.comments]);
  const confessionRevealed = revealed[`CONFESSION:${item.id}`];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="text-[12.5px]">
        <Link href="/admin/confessions" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← {t("confess.admin.back", "All confessions")}
        </Link>
      </div>

      {/* Header */}
      <header>
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">{t("confess.admin.detailTitle", "Confession")}</h1>
          <StatusPill status={item.status} L={L} />
          {item.heldReason && <Pill tone={item.heldReason === "WORDS" ? "danger" : "warning"}>{L.held[item.heldReason]}</Pill>}
          {openReportCount > 0 && (
            <Pill tone="danger">{t("confess.admin.openReports", "Open reports: {n}", { n: openReportCount })}</Pill>
          )}
        </div>
        <p className="mt-1 text-[13.5px] text-[color:var(--color-text-muted)]">
          {item.author ? item.author.name : t("confess.admin.anonymous", "Anonymous")}
          {" · "}
          {item.category
            ? `${item.category.emoji ? `${item.category.emoji} ` : ""}${item.category.name}`
            : t("confess.admin.noCategory", "No category")}
        </p>
        <p className="mt-1 text-[11.5px] text-[color:var(--color-text-subtle)]">
          {t("confess.admin.postedOn", "Posted")} <When iso={item.createdAt} withTime />
          {item.editedAt && (
            <>
              {" · "}
              {t("confess.admin.editedOn", "Edited")} <When iso={item.editedAt} withTime />
            </>
          )}
          {item.reviewedAt && (
            <>
              {" · "}
              {t("confess.admin.reviewedOn", "Last decision")} <When iso={item.reviewedAt} withTime />
            </>
          )}
        </p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-4 sm:space-y-6 min-w-0">
          {/* The confession */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{item.body}</p>
              {item.imageUrl && (
                <Img
                  src={item.imageUrl}
                  alt=""
                  className="mt-4 max-h-96 rounded-[10px] border border-[color:var(--color-border)] object-contain"
                />
              )}
              {/* Muted and not autoplaying, like the gratitude queue: the moderator has to be able to watch it. */}
              {item.video && (
                <div className="mt-4 max-w-lg">
                  <VideoPlayer
                    src={item.video.url}
                    poster={item.video.posterUrl}
                    width={item.video.width}
                    height={item.video.height}
                    maxHeight="384px"
                  />
                </div>
              )}
              {item.rejectionReason && (item.status === "REJECTED" || item.status === "REMOVED") && (
                <div className="mt-4 rounded-[12px] bg-[color:var(--color-danger-soft)] border border-[color:var(--color-danger-soft)] px-3.5 py-3">
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--color-danger-ink)] font-semibold">
                    {t("confess.admin.reasonGiven", "Reason given to the author")}
                  </p>
                  <p className="mt-1 text-[13px] whitespace-pre-wrap break-words">{item.rejectionReason}</p>
                </div>
              )}
              <dl className="mt-4 pt-3 border-t border-[color:var(--color-border-soft)] flex flex-wrap gap-x-6 gap-y-1 text-[12.5px]">
                <Stat label={t("confess.admin.supports", "Support")} value={item.supportCount} />
                <Stat label={t("confess.admin.comments", "Comments")} value={item.commentCount} />
                <Stat label={t("confess.admin.openReportsLabel", "Open reports")} value={item.openReports} danger={item.openReports > 0} />
              </dl>
            </CardBody>
          </Card>

          {/* Reports */}
          <section className="space-y-3">
            <SectionTitle>
              {t("confess.admin.reports", "Reports")}
              {detail.reports.length > 0 && (
                <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                  {detail.reports.length}
                </span>
              )}
            </SectionTitle>
            {reports.length === 0 ? (
              <p className="text-[13.5px] text-[color:var(--color-text-subtle)]">
                {t("confess.admin.noReports", "Nobody has reported this confession or its comments.")}
              </p>
            ) : (
              reports.map((r) => (
                <ReportCard
                  key={r.id}
                  report={r}
                  L={L}
                  onDone={async (res) => {
                    if (res.ok) toast.push(true, res.message);
                    else toast.push(false, res.error);
                    await reload();
                  }}
                />
              ))
            )}
          </section>

          {/* Comments */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>
                {t("confess.admin.comments", "Comments")}
                {detail.comments.length > 0 && (
                  <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                    {detail.comments.length}
                  </span>
                )}
              </SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("confess.admin.commentsHint", "Every comment, including removed ones (greyed out).")}
              </p>
              {detail.comments.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">{t("confess.admin.noComments", "No comments.")}</p>
              ) : (
                <CommentList
                  parent={null}
                  depth={0}
                  thread={thread}
                  t={t}
                  canOpen={canOpen}
                  busy={busy}
                  revealed={revealed}
                  onRemove={removeComment}
                  onRestore={(c) => void restoreComment(c)}
                  onReveal={(c) => reveal({ type: "COMMENT", id: c.id })}
                />
              )}
            </CardBody>
          </Card>

          {/* History */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>{t("confess.admin.history", "History")}</SectionTitle>
              {detail.history.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
                  {t("confess.admin.noHistory", "No moderator has acted on it yet.")}
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {detail.history.map((h) => {
                    const isReveal = h.action === "CONFESSION_AUTHOR_REVEALED";
                    const onComment = h.commentId ? commentText.get(h.commentId) : undefined;
                    return (
                      <li
                        key={h.id}
                        className={cn(
                          "rounded-[12px] border px-3.5 py-3",
                          isReveal
                            ? "bg-[color:var(--color-warning-soft)] border-[color:var(--color-warning-soft)]"
                            : "bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]",
                        )}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <p className="text-[13.5px] font-medium">
                            {L.history[h.action] ?? h.action}
                            <span className="font-normal text-[color:var(--color-text-muted)]">
                              {" · "}
                              {h.adminName ?? t("confess.admin.formerAdmin", "A former admin")}
                            </span>
                          </p>
                          <span className="text-[11.5px] text-[color:var(--color-text-subtle)] tabular-nums">
                            <When iso={h.createdAt} withTime />
                          </span>
                        </div>
                        {h.commentId && (
                          <a
                            href={`#comment-${h.commentId}`}
                            className="mt-0.5 block text-[12px] text-[color:var(--color-brand)] hover:underline truncate"
                          >
                            {t("confess.admin.onAComment", "On a comment")}
                            {onComment !== undefined && `: “${onComment.slice(0, 80)}${onComment.length > 80 ? "…" : ""}”`}
                          </a>
                        )}
                        {h.reason && (
                          <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">{h.reason}</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right rail */}
        <div className="xl:col-span-1 space-y-4 sm:space-y-6">
          {/* Decision */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("confess.admin.decision", "Decision")}</SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {item.status === "PENDING"
                  ? item.heldReason === "WORDS"
                    ? t("confess.admin.heldWordsHint", "Held because it contains a banned word.")
                    : t("confess.admin.heldReviewHint", "Held because every new confession waits for review.")
                  : L.statuses[item.status]}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {detail.allowedActions.map((d) => (
                  <Button
                    key={d}
                    variant={DECISION_VARIANT[d]}
                    size="sm"
                    loading={busy === d}
                    disabled={busy !== null}
                    onClick={() => startDecision(d)}
                  >
                    {L.decisions[d].label}
                  </Button>
                ))}
              </div>
            </CardBody>
          </Card>

          {/* Author */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("confess.admin.author", "Author")}</SectionTitle>
              {item.author ? (
                <>
                  <p className="mt-2 text-[14px] font-medium">{item.author.name}</p>
                  <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
                    {t("confess.admin.postedUnderName", "Posted under their name.")}
                  </p>
                  {canOpen(`/admin/users/${item.author.id}`) && (
                    <Link
                      href={`/admin/users/${item.author.id}`}
                      className="mt-2 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                    >
                      {t("confess.admin.openMember", "Open their member page")} →
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <p className="mt-2 text-[14px] font-medium italic">{t("confess.admin.anonymous", "Anonymous")}</p>
                  <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                    {detail.canReveal
                      ? t(
                          "confess.admin.canRevealHint",
                          "It has been reported, so you can look up who wrote it. That is recorded in the audit log.",
                        )
                      : t(
                          "confess.admin.cantRevealHint",
                          "Who wrote it can only be looked up once the confession has been reported.",
                        )}
                  </p>
                  {confessionRevealed ? (
                    <RevealedCard author={confessionRevealed} t={t} canOpen={canOpen} />
                  ) : (
                    detail.canReveal && (
                      <Button
                        className="mt-3"
                        variant="secondary"
                        size="sm"
                        onClick={() => reveal({ type: "CONFESSION", id: item.id })}
                      >
                        {t("confess.admin.revealConfirm", "Look up the author")}
                      </Button>
                    )
                  )}
                </>
              )}

              <div className="mt-4 pt-3 border-t border-[color:var(--color-border-soft)]">
                <div className="flex items-center gap-2">
                  <p className="text-[13px] font-medium flex-1">{t("confess.admin.wallAccess", "Posting on the wall")}</p>
                  {detail.authorBlocked ? (
                    <Pill tone="danger" dot>
                      {t("confess.admin.isBlocked", "Blocked")}
                    </Pill>
                  ) : (
                    <Pill tone="success" dot>
                      {t("confess.admin.isAllowed", "Allowed")}
                    </Pill>
                  )}
                </div>
                <p className="mt-1 text-[12px] text-[color:var(--color-text-muted)]">
                  {t(
                    "confess.admin.blockHint",
                    "Blocking stops them posting and commenting on the wall without showing you who they are.",
                  )}
                </p>
                <Button
                  className="mt-3"
                  variant={detail.authorBlocked ? "secondary" : "danger"}
                  size="sm"
                  onClick={() => setBlocked(!detail.authorBlocked)}
                >
                  {detail.authorBlocked
                    ? t("confess.admin.unblockTitle", "Let the author back on the wall")
                    : t("confess.admin.blockTitle", "Block the author from the wall")}
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <ReasonModal request={modal} onClose={() => setModal(null)} />
      {toast.node}
    </div>
  );
}

function Stat({ label, value, danger = false }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-[color:var(--color-text-muted)]">{label}</dt>
      <dd className={cn("font-semibold tabular-nums", danger && "text-[color:var(--color-danger)]")}>{value.toLocaleString()}</dd>
    </div>
  );
}

function RevealedCard({ author, t, canOpen }: { author: Revealed; t: T; canOpen: (path: string) => boolean }) {
  return (
    <div className="mt-3 rounded-[12px] bg-[color:var(--color-warning-soft)] border border-[color:var(--color-warning-soft)] px-3.5 py-3">
      <p className="text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--color-warning-ink)] font-semibold">
        {t("confess.admin.revealedTitle", "Written by (recorded)")}
      </p>
      <p className="mt-1 text-[14px] font-medium break-words">{author.displayName}</p>
      <p className="text-[12.5px] text-[color:var(--color-text-muted)] break-all">{author.email}</p>
      <p className="mt-1 text-[12px] text-[color:var(--color-text-subtle)]">
        {t("confess.admin.memberSince", "Member since")} <When iso={author.joinedAt} />
      </p>
      {(author.banned || !author.isActive) && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {author.banned && (
            <Pill tone="danger" dot>
              {t("confess.admin.banned", "Banned")}
            </Pill>
          )}
          {!author.isActive && (
            <Pill dot>{t("confess.admin.deactivated", "Deactivated")}</Pill>
          )}
        </div>
      )}
      {canOpen(`/admin/users/${author.id}`) && (
        <Link
          href={`/admin/users/${author.id}`}
          className="mt-2 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
        >
          {t("confess.admin.openMember", "Open their member page")} →
        </Link>
      )}
    </div>
  );
}

function CommentList({
  parent,
  depth,
  thread,
  ...rest
}: {
  parent: string | null;
  depth: number;
  thread: Map<string | null, AdminComment[]>;
  t: T;
  canOpen: (path: string) => boolean;
  busy: string | null;
  revealed: Record<string, Revealed>;
  onRemove: (c: AdminComment) => void;
  onRestore: (c: AdminComment) => void;
  onReveal: (c: AdminComment) => void;
}) {
  const list = thread.get(parent) ?? [];
  if (!list.length) return null;
  return (
    <ul
      className={cn(
        "space-y-2",
        depth === 0 ? "mt-3" : "mt-2 pl-3 sm:pl-4 border-l-2 border-[color:var(--color-border-soft)]",
      )}
    >
      {list.map((c) => (
        <li key={c.id}>
          <CommentRow c={c} {...rest} />
          {/* Deep threads stop indenting after a few levels so a long chain stays readable on a phone. */}
          <CommentList parent={c.id} depth={Math.min(depth + 1, 4)} thread={thread} {...rest} />
        </li>
      ))}
    </ul>
  );
}

function CommentRow({
  c,
  t,
  canOpen,
  busy,
  revealed,
  onRemove,
  onRestore,
  onReveal,
}: {
  c: AdminComment;
  t: T;
  canOpen: (path: string) => boolean;
  busy: string | null;
  revealed: Record<string, Revealed>;
  onRemove: (c: AdminComment) => void;
  onRestore: (c: AdminComment) => void;
  onReveal: (c: AdminComment) => void;
}) {
  const removed = !!c.removedAt;
  const who = revealed[`COMMENT:${c.id}`];
  return (
    <div
      id={`comment-${c.id}`}
      className={cn(
        "rounded-[12px] border px-3.5 py-3 scroll-mt-24 target:ring-2 target:ring-[color:var(--color-brand)]",
        removed
          ? "bg-[color:var(--color-surface-muted)] border-[color:var(--color-border-soft)]"
          : "bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
        {c.author ? (
          canOpen(`/admin/users/${c.author.id}`) ? (
            <Link href={`/admin/users/${c.author.id}`} className="font-medium hover:underline">
              {c.author.name}
            </Link>
          ) : (
            <span className="font-medium">{c.author.name}</span>
          )
        ) : (
          <span className="font-medium italic text-[color:var(--color-text-muted)]">{t("confess.admin.anonymous", "Anonymous")}</span>
        )}
        <span className="text-[color:var(--color-text-subtle)]">
          <When iso={c.createdAt} withTime />
        </span>
        {c.likeCount > 0 && (
          <span className="text-[color:var(--color-text-subtle)]">
            {t("confess.admin.likes", "{n} likes", { n: c.likeCount })}
          </span>
        )}
        {c.openReports > 0 && (
          <Pill tone="danger">{t("confess.admin.openReports", "Open reports: {n}", { n: c.openReports })}</Pill>
        )}
        {removed && <Pill>{t("confess.admin.commentRemovedPill", "Removed")}</Pill>}
      </div>
      <p
        className={cn(
          "mt-1.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words",
          removed && "text-[color:var(--color-text-subtle)] line-through decoration-[color:var(--color-border-strong)]",
        )}
      >
        {c.body}
      </p>
      {removed && c.removedReason && (
        <p className="mt-1 text-[12px] text-[color:var(--color-text-muted)]">
          {t("confess.admin.removedBecause", "Removed:")} {c.removedReason}
        </p>
      )}
      {who && <RevealedCard author={who} t={t} canOpen={canOpen} />}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {removed ? (
          <Button size="sm" variant="secondary" loading={busy === `restore:${c.id}`} disabled={busy !== null} onClick={() => onRestore(c)}>
            {t("confess.admin.restoreComment", "Put back")}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => onRemove(c)}>
            {t("confess.admin.removeCommentConfirm", "Remove")}
          </Button>
        )}
        {c.canReveal && !who && (
          <Button size="sm" variant="ghost" onClick={() => onReveal(c)}>
            {t("confess.admin.revealConfirm", "Look up the author")}
          </Button>
        )}
      </div>
    </div>
  );
}
