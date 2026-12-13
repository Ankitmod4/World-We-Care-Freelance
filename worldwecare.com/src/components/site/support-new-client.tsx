"use client";

/**
 * /support/new?kind=&targetType=&targetId=
 *
 * One form for every kind of request, in three steps on one page:
 *   1. What do you need? (help, a complaint, a payment problem, an appeal)
 *   2. The topic, or for an appeal the decision being appealed, and for
 *      a payment problem optionally the payment itself.
 *   3. A subject and the message.
 *
 * The decisions and payments come from the server page, so there is
 * nothing to wait for. A decision that already has an open appeal
 * can't be picked again: it links to that appeal instead.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { serverText } from "@/lib/i18n-core";
import { formatCents } from "@/lib/money";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useT } from "./locale-context";
import {
  SUPPORT_CARD,
  SUPPORT_LIMITS,
  appealTargetLabel,
  categoryLabel,
  kindLabel,
  type AppealableDecision,
  type SupportCategory,
  type SupportKind,
  type SupportTicketResponse,
} from "./support-parts";

/** One of the member's payments, given or received, for a dispute. */
export interface DisputablePayment {
  id: string;
  direction: "given" | "received";
  amountCents: number;
  currency: string;
  /** Who it went to, or came from; null when anonymous or unknown. */
  who: string | null;
  causeTitle: string | null;
  purpose: "DONATION" | "COURSE_FEE";
  status: string;
  createdAt: string;
}

const LABEL = "mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]";
const BOX = "space-y-3 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-3.5";
const FIELD =
  "h-11 w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[14px] outline-none focus:border-[color:var(--color-brand)]";

const TOPICS: Record<Exclude<SupportKind, "APPEAL">, SupportCategory[]> = {
  SUPPORT: ["ACCOUNT", "PAYMENT", "PAYOUT", "COURSE", "TECHNICAL", "CONTENT", "SAFETY", "OTHER"],
  COMPLAINT: ["SAFETY", "CONTENT", "COURSE", "ACCOUNT", "PAYMENT", "TECHNICAL", "OTHER"],
  DISPUTE: ["PAYMENT", "REFUND", "PAYOUT", "COURSE", "OTHER"],
};

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export function SupportNewClient({
  initialKind,
  initialTarget,
  decisions,
  payments,
  openAppeals,
  openCount,
}: {
  initialKind: SupportKind | null;
  /** From ?targetType=&targetId= (an appeal) or ?targetId= (a payment). */
  initialTarget: { type: string | null; id: string } | null;
  decisions: AppealableDecision[];
  payments: DisputablePayment[];
  /** "TYPE:id" → the open appeal's ticket id. */
  openAppeals: Record<string, string>;
  /** The member's requests that are still open. */
  openCount: number;
}) {
  const t = useT();
  const router = useRouter();

  const startDecision =
    initialKind === "APPEAL" && initialTarget
      ? (decisions.find((d) => d.targetType === initialTarget.type && d.targetId === initialTarget.id) ?? null)
      : null;
  const startPayment =
    initialKind === "DISPUTE" && initialTarget && payments.some((p) => p.id === initialTarget.id) ? initialTarget.id : "";

  const [kind, setKind] = useState<SupportKind | null>(initialKind);
  const [category, setCategory] = useState<SupportCategory | "">(initialKind === "DISPUTE" ? "PAYMENT" : "");
  const [decisionKey, setDecisionKey] = useState<string>(
    startDecision && !startDecision.appealOpen ? `${startDecision.targetType}:${startDecision.targetId}` : "",
  );
  const [paymentId, setPaymentId] = useState(startPayment);
  const [subject, setSubject] = useState(
    startDecision && !startDecision.appealOpen ? clip(t("support.new.appealSubject", "Appeal: {label}", { label: startDecision.label }), SUPPORT_LIMITS.subjectMax) : "",
  );
  const [autoSubject, setAutoSubject] = useState(subject);
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The appeal link pointed at something that can't be appealed (any more). */
  const missingTarget = initialKind === "APPEAL" && !!initialTarget && !startDecision;

  const decision = useMemo(
    () => decisions.find((d) => `${d.targetType}:${d.targetId}` === decisionKey) ?? null,
    [decisions, decisionKey],
  );

  const pickKind = (k: SupportKind) => {
    setKind(k);
    setError(null);
    if (k === "DISPUTE") setCategory((c) => (c && TOPICS.DISPUTE.includes(c) ? c : "PAYMENT"));
    else if (k !== "APPEAL") setCategory((c) => (c && TOPICS[k].includes(c) ? c : ""));
    // An appeal's subject was filled in for it; it means nothing for another kind.
    if (k !== "APPEAL" && subject === autoSubject) {
      setSubject("");
      setAutoSubject("");
    }
  };

  const pickDecision = (d: AppealableDecision) => {
    setDecisionKey(`${d.targetType}:${d.targetId}`);
    if (!subject.trim() || subject === autoSubject) {
      const s = clip(t("support.new.appealSubject", "Appeal: {label}", { label: d.label }), SUPPORT_LIMITS.subjectMax);
      setSubject(s);
      setAutoSubject(s);
    }
  };

  const subjectLen = subject.trim().length;
  const bodyLen = body.trim().length;
  const ready =
    !!kind &&
    (kind === "APPEAL" ? !!decision && !decision.appealOpen : !!category) &&
    subjectLen >= SUPPORT_LIMITS.subjectMin &&
    subjectLen <= SUPPORT_LIMITS.subjectMax &&
    bodyLen >= SUPPORT_LIMITS.bodyMin &&
    bodyLen <= SUPPORT_LIMITS.bodyMax;

  const submit = async () => {
    if (!ready || saving || !kind) return;
    setSaving(true);
    setError(null);
    const payload: Record<string, unknown> = { kind, subject: subject.trim(), body: body.trim() };
    if (kind === "APPEAL" && decision) {
      payload.targetType = decision.targetType;
      payload.targetId = decision.targetId;
    } else {
      payload.category = category;
      if (kind === "DISPUTE" && paymentId) payload.targetId = paymentId;
    }
    try {
      const res = await fetch("/api/user/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = (await res.json().catch(() => ({}))) as Partial<SupportTicketResponse> & { error?: string };
      if (!res.ok || !d.ticket) {
        setError(serverText(t, d?.error) || t("support.new.failed", "Couldn't send it. Try again."));
        return;
      }
      router.push(`/support/${d.ticket.id}`);
      router.refresh();
    } catch {
      setError(t("support.new.network", "Network error. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const kinds: { value: SupportKind; title: string; blurb: string }[] = [
    {
      value: "SUPPORT",
      title: t("support.new.kindHelp", "Get help"),
      blurb: t("support.new.kindHelpBlurb", "A question, or something on the site isn't working."),
    },
    {
      value: "COMPLAINT",
      title: t("support.new.kindComplaint", "Make a complaint"),
      blurb: t("support.new.kindComplaintBlurb", "About a member, a teacher, a course or about us."),
    },
    {
      value: "DISPUTE",
      title: t("support.new.kindDispute", "A payment problem"),
      blurb: t("support.new.kindDisputeBlurb", "A donation, a course fee, a refund or a payout."),
    },
    {
      value: "APPEAL",
      title: t("support.new.kindAppeal", "Appeal a decision"),
      blurb: t("support.new.kindAppealBlurb", "Something of yours was taken down, turned down or blocked."),
    },
  ];

  const paymentLabel = (p: DisputablePayment): string => {
    const amount = formatCents(p.amountCents, p.currency);
    const when = new Date(p.createdAt).toLocaleDateString();
    const what =
      p.purpose === "COURSE_FEE"
        ? p.direction === "given"
          ? t("support.new.payCourseFee", "Course fee {amount}", { amount })
          : t("support.new.payCourseFeeIn", "Course fee received {amount}", { amount })
        : p.direction === "given"
          ? p.who
            ? t("support.new.payGivenTo", "{amount} to {who}", { amount, who: p.who })
            : t("support.new.payGiven", "{amount} given", { amount })
          : p.who
            ? t("support.new.payFrom", "{amount} from {who}", { amount, who: p.who })
            : t("support.new.payReceived", "{amount} received", { amount });
    const cause = p.causeTitle ? ` · ${p.causeTitle}` : "";
    return `${when} · ${what}${cause}`;
  };

  const step = (n: number, title: string) => (
    <p className="flex items-center gap-2 text-[13px] font-semibold">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-tint)] text-[11px] font-semibold tabular-nums text-[color:var(--color-brand-ink)]">
        {n}
      </span>
      {title}
    </p>
  );

  return (
    <>
      <Link
        href="/support"
        className="mb-3 inline-flex items-center gap-1 text-[13px] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]"
      >
        {t("support.new.back", "← My requests")}
      </Link>

      <div className={`overflow-hidden ${SUPPORT_CARD}`}>
        <div className="border-b border-[color:var(--color-border-soft)] px-5 py-4">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{t("support.new.title", "Contact the team")}</h1>
          <p className="mt-1 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
            {t(
              "support.new.blurb",
              "A person on the World We Care team reads every request. You'll get a notification when they reply.",
            )}
          </p>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          {openCount >= SUPPORT_LIMITS.openTicketsMax && (
            <div role="status" className="rounded-[12px] bg-[color:var(--color-warning-soft)] px-4 py-3 text-[13px] text-[color:var(--color-warning-ink)]">
              {t(
                "support.new.tooMany",
                "You have {n} open requests. Please wait for those to be answered, or add to one of them.",
                { n: openCount },
              )}{" "}
              <Link href="/support" className="font-semibold underline">
                {t("support.new.seeOpen", "See them")}
              </Link>
            </div>
          )}

          {/* 1. What do you need? */}
          <section className={BOX}>
            {step(1, t("support.new.step1", "What do you need?"))}
            <div role="radiogroup" aria-label={t("support.new.step1", "What do you need?")} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {kinds.map((k) => {
                const on = kind === k.value;
                return (
                  <button
                    key={k.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => pickKind(k.value)}
                    className={
                      "flex items-start gap-2.5 rounded-[14px] border px-3.5 py-3 text-left transition-colors " +
                      (on
                        ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)]"
                        : "border-[color:var(--color-border)] hover:border-[color:var(--color-border-strong)]")
                    }
                  >
                    <span aria-hidden className="text-[18px] leading-none">
                      {kindLabel(t, k.value).emoji}
                    </span>
                    <span className="min-w-0">
                      <span className={"block text-[14px] font-semibold " + (on ? "text-[color:var(--color-brand-ink)]" : "")}>
                        {k.title}
                      </span>
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-[color:var(--color-text-muted)]">{k.blurb}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Topic, or the decision being appealed */}
          {kind && kind !== "APPEAL" && (
            <section className={BOX}>
              {step(2, t("support.new.step2", "What is it about?"))}
              <div role="radiogroup" aria-label={t("support.new.step2", "What is it about?")} className="flex flex-wrap gap-1.5">
                {TOPICS[kind].map((c) => {
                  const on = category === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setCategory(c)}
                      className={
                        "inline-flex h-9 items-center rounded-full border px-3 text-[13px] font-medium transition-colors " +
                        (on
                          ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
                          : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
                      }
                    >
                      {categoryLabel(t, c)}
                    </button>
                  );
                })}
              </div>

              {category === "SAFETY" && (
                <p className="rounded-[12px] bg-[color:var(--color-danger-soft)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[color:var(--color-danger-ink)]">
                  {t(
                    "support.new.safetyNote",
                    "If anyone is in danger right now, call your local emergency number first. We are not an emergency service.",
                  )}
                </p>
              )}

              {kind === "DISPUTE" && (
                <label className="block">
                  <span className={LABEL}>{t("support.new.whichPayment", "Which payment? (optional)")}</span>
                  {payments.length === 0 ? (
                    <span className="block text-[12.5px] text-[color:var(--color-text-subtle)]">
                      {t("support.new.noPayments", "We can't find any payments on your account. Describe it below instead.")}
                    </span>
                  ) : (
                    <select value={paymentId} onChange={(e) => setPaymentId(e.target.value)} className={FIELD}>
                      <option value="">{t("support.new.noPayment", "Not one payment in particular")}</option>
                      {payments.map((p) => (
                        <option key={p.id} value={p.id}>
                          {paymentLabel(p)}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
              )}
            </section>
          )}

          {kind === "APPEAL" && (
            <section className={BOX}>
              {step(2, t("support.new.step2Appeal", "Which decision?"))}
              {missingTarget && (
                <p role="status" className="rounded-[12px] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[12.5px] text-[color:var(--color-warning-ink)]">
                  {t(
                    "support.new.targetGone",
                    "That decision can't be appealed: it may already have been reversed. Pick another one below, or choose Get help.",
                  )}
                </p>
              )}
              {decisions.length === 0 ? (
                <p className="text-[13px] text-[color:var(--color-text-muted)]">
                  {t(
                    "support.new.noDecisions",
                    "There's nothing to appeal on your account. If you think we got something wrong, choose Get help or Make a complaint instead.",
                  )}
                </p>
              ) : (
                <ul role="radiogroup" aria-label={t("support.new.step2Appeal", "Which decision?")} className="space-y-2">
                  {decisions.map((d) => {
                    const key = `${d.targetType}:${d.targetId}`;
                    const on = decisionKey === key;
                    const openId = openAppeals[key];
                    return (
                      <li key={key}>
                        <div
                          className={
                            "rounded-[14px] border px-3.5 py-3 transition-colors " +
                            (d.appealOpen
                              ? "border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)]"
                              : on
                                ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)]"
                                : "border-[color:var(--color-border)] hover:border-[color:var(--color-border-strong)]")
                          }
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={on}
                            disabled={d.appealOpen}
                            onClick={() => pickDecision(d)}
                            className="block w-full text-left disabled:cursor-default"
                          >
                            <span className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[color:var(--color-text-subtle)]">
                              <span className="font-semibold uppercase tracking-[0.06em]">{appealTargetLabel(t, d.targetType)}</span>
                              {d.decidedAt && (
                                <>
                                  <span aria-hidden>·</span>
                                  <span>{new Date(d.decidedAt).toLocaleDateString()}</span>
                                </>
                              )}
                            </span>
                            <span className="mt-1 block break-words text-[13.5px] font-medium">{d.label}</span>
                            {d.reason && (
                              <span className="mt-1 block break-words text-[12.5px] text-[color:var(--color-text-muted)]">
                                {t("support.new.reasonGiven", "Reason given: {reason}", { reason: d.reason })}
                              </span>
                            )}
                          </button>
                          {d.appealOpen && (
                            <p className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                              {t("support.new.alreadyAppealing", "You're already appealing this.")}
                              {openId ? (
                                <Link href={`/support/${openId}`} className="font-semibold text-[color:var(--color-brand)] hover:underline">
                                  {t("support.new.goToAppeal", "Go to your appeal")}
                                </Link>
                              ) : (
                                <Link href="/support" className="font-semibold text-[color:var(--color-brand)] hover:underline">
                                  {t("support.new.goToAppeal", "Go to your appeal")}
                                </Link>
                              )}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* 3. Subject and message */}
          {kind && (kind !== "APPEAL" || decisions.some((d) => !d.appealOpen)) && (
            <section className={BOX}>
              {step(3, t("support.new.step3", "Tell us more"))}
              <label className="block">
                <span className={LABEL}>{t("support.new.subject", "Subject")}</span>
                <Input
                  value={subject}
                  maxLength={SUPPORT_LIMITS.subjectMax}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={
                    kind === "DISPUTE"
                      ? t("support.new.subjectDispute", "I was charged twice for one donation")
                      : kind === "COMPLAINT"
                        ? t("support.new.subjectComplaint", "A member keeps sending me messages")
                        : kind === "APPEAL"
                          ? t("support.new.subjectAppeal", "Please look at this decision again")
                          : t("support.new.subjectHelp", "I can't change my email address")
                  }
                />
              </label>
              <label className="block">
                <span className={LABEL}>{t("support.new.message", "Message")}</span>
                <Textarea
                  value={body}
                  rows={7}
                  maxLength={SUPPORT_LIMITS.bodyMax}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={
                    kind === "APPEAL"
                      ? t("support.new.bodyAppeal", "Why you think the decision was wrong, and anything the team may not have known.")
                      : kind === "DISPUTE"
                        ? t("support.new.bodyDispute", "What happened, the amount and the date. Never share card numbers or passwords.")
                        : kind === "COMPLAINT"
                          ? t("support.new.bodyComplaint", "Who or what it is about, what happened and when. Links help.")
                          : t("support.new.bodyHelp", "What you were trying to do and what happened instead.")
                  }
                />
                <span className="mt-1 flex justify-between gap-2 text-[11.5px] text-[color:var(--color-text-subtle)]">
                  <span>
                    {bodyLen < SUPPORT_LIMITS.bodyMin
                      ? t("support.new.bodyMin", "At least {n} characters.", { n: SUPPORT_LIMITS.bodyMin })
                      : ""}
                  </span>
                  <span className="tabular-nums">
                    {body.length}/{SUPPORT_LIMITS.bodyMax}
                  </span>
                </span>
              </label>
            </section>
          )}
        </div>

        <div className="border-t border-[color:var(--color-border-soft)] px-4 py-3 sm:px-5">
          {error && (
            <p className="mb-2 text-[12.5px] text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <Link href="/support">
              <Button variant="secondary" size="sm">
                {t("support.new.cancel", "Cancel")}
              </Button>
            </Link>
            <Button size="sm" loading={saving} onClick={() => void submit()} disabled={!ready}>
              {kind === "APPEAL" ? t("support.new.sendAppeal", "Send appeal") : t("support.new.send", "Send")}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
