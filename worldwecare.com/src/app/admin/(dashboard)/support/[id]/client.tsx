"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/components/site/locale-context";
import { useAdminAccess, useCanOpen } from "@/components/admin/admin-access";
import { allows, ESCALATION_TEAMS, type AdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import { PRIORITIES, STATUSES } from "../constants";
import {
  KindPill,
  Pill,
  PriorityPill,
  Ref,
  SectionTitle,
  StatusPill,
  When,
  sendJson,
  supportAdminLabels,
  useToast,
  type SendResult,
  type SupportAdminLabels,
  type TicketDetail,
  type TicketMessage,
  type TicketPriority,
  type TicketStatus,
} from "../shared";

type T = ReturnType<typeof useT>;

const SELECT =
  "h-10 w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[13.5px] outline-none focus:border-[color:var(--color-brand)] disabled:opacity-60";
const LINK = "text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline";
const BODY_MAX = 5000;

/**
 * One support ticket for the team.
 *
 * Left: the conversation, oldest first, with staff notes highlighted,
 * and the reply box. A reply reaches the member as "<first name> from
 * World We Care" and waits for them; "Send and resolve" resolves it in
 * the same step. A staff note is never shown to the member.
 *
 * Right: status, priority and assignee, the member, what the ticket is
 * about, and the history of changes.
 */
export function SupportDetailClient({ initial, me }: { initial: TicketDetail; me: { id: string; displayName: string } }) {
  const t = useT();
  const L = supportAdminLabels(t);
  const canOpen = useCanOpen();
  const toast = useToast();
  const [detail, setDetail] = useState(initial);
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const { ticket, member } = detail;
  const failed = t("admin.support.failed", "That didn't work. Try again.");
  const base = `/api/admin/support/tickets/${ticket.id}`;
  const firstName = me.displayName.trim().split(/\s+/)[0] || "Support";

  const reload = useCallback(async () => {
    const res = await fetch(base, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setDetail((await res.json()) as TicketDetail);
  }, [base]);

  /** A failed write: say why, and when the ticket changed under us, show it as it is now. */
  const failedWith = async (r: Extract<SendResult<unknown>, { ok: false }>) => {
    if (r.status === 400 || r.status === 409) await reload();
    toast.push(false, r.error);
  };

  /* ── reply ── */

  const send = async (resolve: boolean) => {
    const key = internal ? "note" : resolve ? "resolve" : "send";
    setBusy(key);
    const r = await sendJson<TicketDetail>(
      "POST",
      `${base}/messages`,
      { body: body.trim(), ...(internal ? { internal: true } : {}), ...(resolve && !internal ? { status: "RESOLVED" } : {}) },
      failed,
    );
    setBusy(null);
    if (!r.ok) {
      await failedWith(r);
      return;
    }
    setDetail(r.data);
    setBody("");
    toast.push(
      true,
      internal
        ? t("admin.support.noteAdded", "Note added. Only the team can see it.")
        : resolve
          ? t("admin.support.sentResolved", "Sent and resolved. The member has been told.")
          : t("admin.support.sent", "Sent. The member has been told."),
    );
  };

  /* ── status, priority, assignee ── */

  const access = useAdminAccess();
  const router = useRouter();
  const isSupport = allows(access, "support.manage");
  const [escalateTo, setEscalateTo] = useState("");
  const [escalateNote, setEscalateNote] = useState("");
  const escalatedLabel = ticket.escalatedTo ? (ESCALATION_TEAMS.find((x) => x.key === ticket.escalatedTo)?.label ?? ticket.escalatedTo) : null;
  // Support escalates; the team it went to (or support) can hand it back.
  const canHandBack = !!ticket.escalatedTo && (isSupport || allows(access, ticket.escalatedTo as AdminPermission));

  const update = async (
    key: string,
    patch: { status?: TicketStatus; priority?: TicketPriority; assignedToId?: string | null; escalateTo?: string | null; note?: string },
    done: string,
  ) => {
    setBusy(key);
    const r = await sendJson<TicketDetail & { leftQueue?: boolean }>("PATCH", base, patch, failed);
    setBusy(null);
    if (!r.ok) {
      await failedWith(r);
      return;
    }
    if (r.data.leftQueue) {
      // Handed back: it's no longer in this team's queue.
      toast.push(true, done);
      router.push("/admin/support");
      return;
    }
    setDetail(r.data);
    toast.push(true, done);
  };

  const target =
    ticket.kind === "COMPLAINT" && ticket.targetType === "COURSE"
      ? t("admin.support.targetCourseComplaint", "A course")
      : ticket.targetType
        ? (L.targets[ticket.targetType] ?? ticket.targetType)
        : null;
  const targetPath = ticket.targetLink ? ticket.targetLink.split("?")[0] : null;
  const targetLinkLabel =
    ticket.targetType === "DONATION"
      ? t("admin.support.openPayment", "Open the payment")
      : ticket.kind === "COMPLAINT" && ticket.targetType === "COURSE"
        ? t("admin.support.openCourse", "Open the course")
        : ticket.targetType === "TEACHER"
          ? t("admin.support.openTeacher", "Open the teacher")
          : ticket.kind === "APPEAL"
            ? t("admin.support.openDecision", "Open the decision")
            : t("admin.support.openTarget", "Open what it's about");

  const canWrite = body.trim().length > 0 && body.length <= BODY_MAX && busy === null;
  const agentName = (id: string | null) =>
    id ? (detail.agents.find((a) => a.id === id)?.name ?? t("admin.support.formerAdmin", "Former admin")) : t("admin.support.unassigned", "Unassigned");

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="text-[12.5px]">
        <Link href="/admin/support" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← {t("admin.support.back", "All tickets")}
        </Link>
      </div>

      {/* Header */}
      <header>
        <div className="flex items-center gap-1.5 flex-wrap">
          <Ref value={ticket.ref} className="mr-1" />
          <KindPill kind={ticket.kind} L={L} />
          {ticket.category && <Pill>{L.categories[ticket.category] ?? ticket.category}</Pill>}
          {target && <Pill>{target}</Pill>}
          <StatusPill status={ticket.status} L={L} />
          {ticket.priority !== "NORMAL" && <PriorityPill priority={ticket.priority} L={L} />}
        </div>
        <h1 className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] break-words">{ticket.subject}</h1>
        <p className="mt-1 text-[11.5px] text-[color:var(--color-text-subtle)]">
          {t("admin.support.openedOn", "Opened")} <When iso={ticket.createdAt} withTime />
          {" · "}
          {t("admin.support.lastMessage", "Last message")} <When iso={ticket.lastMessageAt} withTime />
          {ticket.resolvedAt && (
            <>
              {" · "}
              {t("admin.support.resolvedOn", "Resolved")} <When iso={ticket.resolvedAt} withTime />
            </>
          )}
          {ticket.closedAt && (
            <>
              {" · "}
              {t("admin.support.closedOn", "Closed")} <When iso={ticket.closedAt} withTime />
            </>
          )}
        </p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Left column: the conversation */}
        <div className="xl:col-span-2 space-y-4 sm:space-y-6 min-w-0">
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>
                {t("admin.support.conversation", "Conversation")}
                <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                  {detail.messages.length}
                </span>
              </SectionTitle>
              <ol className="mt-3 space-y-2">
                {detail.messages.map((m) => (
                  <li key={m.id}>
                    <MessageRow m={m} t={t} />
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>

          {/* Reply */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SectionTitle>
                  {internal ? t("admin.support.addNote", "Add a staff note") : t("admin.support.reply", "Reply to the member")}
                </SectionTitle>
                <label className="flex items-center gap-2 text-[13px] text-[color:var(--color-text-muted)]">
                  <Switch checked={internal} onChange={setInternal} label={t("admin.support.internalToggle", "Staff note")} />
                  {t("admin.support.internalToggle", "Staff note")}
                </label>
              </div>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {internal
                  ? t("admin.support.internalHint", "Only the team sees staff notes. The member is not told.")
                  : t("admin.support.replyHint", "The member sees this from “{name} from World We Care” and gets a notification.", {
                      name: firstName,
                    })}
              </p>
              {ticket.status === "CLOSED" && !internal && (
                <p className="mt-2 rounded-[10px] bg-[color:var(--color-surface-muted)] px-3 py-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                  {t("admin.support.closedReplyHint", "This ticket is closed. Replying opens it again, waiting for the member.")}
                </p>
              )}
              <Textarea
                className={cn("mt-3", internal && "bg-[color:var(--color-warning-soft)]")}
                rows={5}
                value={body}
                maxLength={BODY_MAX}
                onChange={(e) => setBody(e.target.value)}
                aria-label={internal ? t("admin.support.addNote", "Add a staff note") : t("admin.support.reply", "Reply to the member")}
                placeholder={
                  internal
                    ? t("admin.support.notePlaceholder", "What the next person on the team should know…")
                    : t("admin.support.replyPlaceholder", "Write to the member…")
                }
              />
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                <span className="mr-auto text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                  {body.length}/{BODY_MAX}
                </span>
                {internal ? (
                  <Button size="sm" variant="secondary" loading={busy === "note"} disabled={!canWrite} onClick={() => void send(false)}>
                    {t("admin.support.saveNote", "Add note")}
                  </Button>
                ) : (
                  <>
                    <Button size="sm" variant="secondary" loading={busy === "send"} disabled={!canWrite} onClick={() => void send(false)}>
                      {t("admin.support.send", "Send")}
                    </Button>
                    <Button size="sm" loading={busy === "resolve"} disabled={!canWrite} onClick={() => void send(true)}>
                      {t("admin.support.sendResolve", "Send and resolve")}
                    </Button>
                  </>
                )}
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Right rail */}
        <div className="xl:col-span-1 space-y-4 sm:space-y-6">
          {/* Ticket */}
          <Card>
            <CardBody className="p-5 space-y-3">
              <SectionTitle>{t("admin.support.ticket", "Ticket")}</SectionTitle>
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
                  {t("admin.support.status", "Status")}
                </span>
                <select
                  className={SELECT}
                  value={ticket.status}
                  disabled={busy !== null}
                  onChange={(e) =>
                    void update("status", { status: e.target.value as TicketStatus }, t("admin.support.statusChanged", "Status changed."))
                  }
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {L.statuses[s]}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[11.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.support.statusHint", "Resolving or closing it tells the member.")}
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
                  {t("admin.support.priority", "Priority")}
                </span>
                <select
                  className={SELECT}
                  value={ticket.priority}
                  disabled={busy !== null}
                  onChange={(e) =>
                    void update(
                      "priority",
                      { priority: e.target.value as TicketPriority },
                      t("admin.support.priorityChanged", "Priority changed."),
                    )
                  }
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {L.priorities[p]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
                  {t("admin.support.assignee", "Assignee")}
                </span>
                <select
                  className={SELECT}
                  value={ticket.assignedTo?.id ?? ""}
                  disabled={busy !== null}
                  onChange={(e) =>
                    void update(
                      "assign",
                      { assignedToId: e.target.value || null },
                      e.target.value ? t("admin.support.assigned", "Assigned.") : t("admin.support.unassignedToast", "Unassigned."),
                    )
                  }
                >
                  <option value="">{t("admin.support.unassigned", "Unassigned")}</option>
                  {ticket.assignedTo && !detail.agents.some((a) => a.id === ticket.assignedTo!.id) && (
                    <option value={ticket.assignedTo.id}>{ticket.assignedTo.name}</option>
                  )}
                  {detail.agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              {ticket.assignedTo?.id !== me.id && detail.agents.some((a) => a.id === me.id) && (
                <button
                  type="button"
                  className={LINK}
                  disabled={busy !== null}
                  onClick={() => void update("assign", { assignedToId: me.id }, t("admin.support.assignedToYou", "Assigned to you."))}
                >
                  {t("admin.support.assignMe", "Assign to me")}
                </button>
              )}
            </CardBody>
          </Card>

          {/* Escalation: hand the ticket to another team */}
          {(isSupport || canHandBack) && (
            <Card>
              <CardBody className="space-y-3 p-5">
                <SectionTitle>{t("admin.support.escalation", "Team")}</SectionTitle>
                <p className="text-[13px] text-[color:var(--color-text-muted)]">
                  {escalatedLabel
                    ? t("admin.support.escalatedTo", "Escalated to {team}. They can see it and reply.", { team: escalatedLabel })
                    : t("admin.support.withSupport", "With the support team.")}
                </p>
                {isSupport && (
                  <>
                    <select
                      className={SELECT}
                      value={escalateTo}
                      disabled={busy !== null}
                      onChange={(e) => setEscalateTo(e.target.value)}
                      aria-label={t("admin.support.escalateTo", "Escalate to")}
                    >
                      <option value="">{t("admin.support.chooseTeam", "Choose a team…")}</option>
                      {ESCALATION_TEAMS.filter((x) => x.key !== ticket.escalatedTo).map((x) => (
                        <option key={x.key} value={x.key}>
                          {x.label}
                        </option>
                      ))}
                    </select>
                    <Textarea
                      value={escalateNote}
                      onChange={(e) => setEscalateNote(e.target.value)}
                      rows={2}
                      maxLength={2000}
                      placeholder={t("admin.support.escalateNote", "What do they need to look at? (only the team sees this)")}
                    />
                    <Button
                      variant="secondary"
                      className="w-full"
                      disabled={!escalateTo || busy !== null}
                      loading={busy === "escalate"}
                      onClick={async () => {
                        await update("escalate", { escalateTo, note: escalateNote.trim() }, t("admin.support.escalated", "Escalated. That team has been told."));
                        setEscalateTo("");
                        setEscalateNote("");
                      }}
                    >
                      {t("admin.support.escalate", "Escalate")}
                    </Button>
                  </>
                )}
                {canHandBack && (
                  <button
                    type="button"
                    className={LINK}
                    disabled={busy !== null}
                    onClick={() => void update("escalate", { escalateTo: null }, t("admin.support.handedBack", "Handed back to support."))}
                  >
                    {t("admin.support.handBack", "Hand back to support")}
                  </button>
                )}
              </CardBody>
            </Card>
          )}

          {/* Member */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.support.member", "Member")}</SectionTitle>
              <p className="mt-2 text-[14px] font-medium break-words">{member.name}</p>
              <p className="text-[12.5px] text-[color:var(--color-text-muted)] break-all">{member.email}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Pill tone={member.status === "ACTIVE" ? "success" : "danger"} dot>
                  {L.memberStatuses[member.status as keyof SupportAdminLabels["memberStatuses"]] ?? member.status}
                </Pill>
                <span className="text-[12px] text-[color:var(--color-text-subtle)]">
                  {t("admin.support.memberSince", "Member since")} <When iso={member.memberSince} />
                </span>
              </div>
              <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                {member.otherTickets === 0 ? (
                  t("admin.support.noOtherTickets", "No other tickets.")
                ) : (
                  <Link href={`/admin/support?filter=ALL&q=${encodeURIComponent(member.email)}`} className={LINK}>
                    {member.otherTickets === 1
                      ? t("admin.support.oneOtherTicket", "1 other ticket")
                      : t("admin.support.nOtherTickets", "{n} other tickets", { n: member.otherTickets })}
                  </Link>
                )}
              </p>
              {canOpen(`/admin/users/${member.id}`) && (
                <Link href={`/admin/users/${member.id}`} className={cn(LINK, "mt-2 inline-block")}>
                  {t("admin.support.openMember", "Open their member page")} →
                </Link>
              )}
            </CardBody>
          </Card>

          {/* What it's about */}
          {(target || ticket.targetLink) && (
            <Card>
              <CardBody className="p-5">
                <SectionTitle>{t("admin.support.about", "What it's about")}</SectionTitle>
                {target && <p className="mt-2 text-[13.5px]">{target}</p>}
                {ticket.targetId && (
                  <p className="mt-0.5 font-mono text-[11.5px] text-[color:var(--color-text-subtle)] break-all">{ticket.targetId}</p>
                )}
                {ticket.targetLink && targetPath && canOpen(targetPath) ? (
                  <Link href={ticket.targetLink} className={cn(LINK, "mt-2 inline-block")}>
                    {targetLinkLabel} →
                  </Link>
                ) : ticket.targetLink ? (
                  <p className="mt-2 text-[12px] text-[color:var(--color-text-subtle)]">
                    {t("admin.support.targetNoAccess", "Your roles can't open that page.")}
                  </p>
                ) : null}
              </CardBody>
            </Card>
          )}

          {/* History */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.support.history", "History")}</SectionTitle>
              {detail.history.length === 0 ? (
                <p className="mt-2 text-[13px] text-[color:var(--color-text-subtle)]">
                  {t("admin.support.noHistory", "No changes yet.")}
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {detail.history.map((h) => (
                    <li key={h.id} className="rounded-[12px] border border-[color:var(--color-border-soft)] px-3 py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <p className="text-[12.5px] font-medium">{h.adminName}</p>
                        <span className="text-[11px] text-[color:var(--color-text-subtle)] tabular-nums">
                          <When iso={h.createdAt} withTime />
                        </span>
                      </div>
                      <ul className="mt-1 space-y-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                        {describeChanges(h.changes, L, t, agentName).map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                      {h.reason && <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)] break-words">{h.reason}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {toast.node}
    </div>
  );
}

/** One line per change: "Status: Waiting for us → Resolved". */
function describeChanges(changes: unknown, L: SupportAdminLabels, t: T, agentName: (id: string | null) => string): string[] {
  if (!changes || typeof changes !== "object") return [];
  const c = changes as Record<string, unknown>;
  const pair = (v: unknown): [unknown, unknown] | null => (Array.isArray(v) && v.length === 2 ? [v[0], v[1]] : null);
  const out: string[] = [];
  const s = pair(c.status);
  if (s) {
    out.push(
      t("admin.support.hStatus", "Status: {from} → {to}", {
        from: L.statuses[s[0] as TicketStatus] ?? String(s[0]),
        to: L.statuses[s[1] as TicketStatus] ?? String(s[1]),
      }),
    );
  }
  const p = pair(c.priority);
  if (p) {
    out.push(
      t("admin.support.hPriority", "Priority: {from} → {to}", {
        from: L.priorities[p[0] as TicketPriority] ?? String(p[0]),
        to: L.priorities[p[1] as TicketPriority] ?? String(p[1]),
      }),
    );
  }
  const e = pair(c.escalatedTo);
  if (e) {
    const team = (k: unknown) => (typeof k === "string" ? (ESCALATION_TEAMS.find((x) => x.key === k)?.label ?? k) : t("admin.support.supportTeam", "Support"));
    out.push(t("admin.support.hEscalated", "Team: {from} → {to}", { from: team(e[0]), to: team(e[1]) }));
  }
  const a = pair(c.assignedToId);
  if (a) {
    out.push(
      t("admin.support.hAssigned", "Assignee: {from} → {to}", {
        from: agentName(typeof a[0] === "string" ? a[0] : null),
        to: agentName(typeof a[1] === "string" ? a[1] : null),
      }),
    );
  }
  return out;
}

function MessageRow({ m, t }: { m: TicketMessage; t: T }) {
  if (m.authorType === "SYSTEM") {
    return (
      <p className="py-1 text-center text-[12px] text-[color:var(--color-text-subtle)]">
        {m.body} · <When iso={m.createdAt} withTime />
      </p>
    );
  }
  const team = m.authorType === "ADMIN";
  return (
    <div
      className={cn(
        "rounded-[12px] border px-3.5 py-3",
        m.internal
          ? "bg-[color:var(--color-warning-soft)] border-[color:var(--color-warning-soft)]"
          : team
            ? "bg-[color:var(--color-brand-soft)] border-[color:var(--color-brand-soft)]"
            : "bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
        <span className="font-medium">{m.authorName}</span>
        {m.internal ? (
          <Pill tone="warning">{t("admin.support.staffNote", "Staff note")}</Pill>
        ) : team ? (
          <Pill tone="brand">{t("admin.support.teamReply", "Team reply")}</Pill>
        ) : (
          <Pill>{t("admin.support.memberMessage", "Member")}</Pill>
        )}
        <span className="text-[color:var(--color-text-subtle)]">
          <When iso={m.createdAt} withTime />
        </span>
      </div>
      <p className="mt-1.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">{m.body}</p>
    </div>
  );
}
