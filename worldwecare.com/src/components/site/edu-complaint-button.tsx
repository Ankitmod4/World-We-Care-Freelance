"use client";

/**
 * "Report" on a course or a teacher's page: a short form (what's wrong,
 * and what happened) that opens a complaint with the team. It is an
 * ordinary support ticket (kind COMPLAINT, category COURSE or TEACHER,
 * linked to the course or teacher), so the member follows it, and gets
 * the team's replies, under Help & support. The Education team sees it
 * too (src/lib/support.ts ticketScope).
 *
 * Signed out, it links to sign in and comes back here. Leave it off the
 * member's own course and their own teacher page.
 */

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { serverText } from "@/lib/i18n-core";
import { useT } from "./locale-context";
import { SUPPORT_LIMITS } from "./support-parts";

type Kind = "COURSE" | "TEACHER";
type T = ReturnType<typeof useT>;

function reasonsFor(t: T, kind: Kind): { value: string; label: string; hint: string }[] {
  if (kind === "COURSE") {
    return [
      { value: "misleading", label: t("edu.complain.cMisleading", "Not what it says"), hint: t("edu.complain.cMisleadingHint", "The description, price or level is misleading.") },
      { value: "classes", label: t("edu.complain.cClasses", "Classes didn't happen"), hint: t("edu.complain.cClassesHint", "Cancelled, missed or much shorter than promised.") },
      { value: "content", label: t("edu.complain.cContent", "Inappropriate content"), hint: t("edu.complain.cContentHint", "Offensive, unsafe or copied material.") },
      { value: "safety", label: t("edu.complain.cSafety", "A safety concern"), hint: t("edu.complain.cSafetyHint", "Something put a learner, or a child, at risk.") },
      { value: "other", label: t("edu.complain.other", "Something else"), hint: t("edu.complain.otherHint", "Tell us below.") },
    ];
  }
  return [
    { value: "behaviour", label: t("edu.complain.tBehaviour", "How they behaved"), hint: t("edu.complain.tBehaviourHint", "Rude, unfair or unprofessional with learners.") },
    { value: "qualifications", label: t("edu.complain.tQualifications", "Misleading profile"), hint: t("edu.complain.tQualificationsHint", "Qualifications or experience that aren't true.") },
    { value: "contact", label: t("edu.complain.tContact", "Unwanted contact"), hint: t("edu.complain.tContactHint", "Messages or requests outside the course.") },
    { value: "safety", label: t("edu.complain.tSafety", "A safety concern"), hint: t("edu.complain.tSafetyHint", "Something put a learner, or a child, at risk.") },
    { value: "other", label: t("edu.complain.other", "Something else"), hint: t("edu.complain.otherHint", "Tell us below.") },
  ];
}

export function EduComplaintButton({
  kind,
  targetId,
  name,
  signedIn,
  className,
}: {
  kind: Kind;
  /** The course id, or the teacher's user id. */
  targetId: string;
  /** The course title or the teacher's name, for the form and the subject line. */
  name: string;
  signedIn: boolean;
  className?: string;
}) {
  const t = useT();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const label = kind === "COURSE" ? t("edu.complain.course", "Report this course") : t("edu.complain.teacher", "Report this teacher");
  const look = cn(
    "inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)] transition-colors",
    className,
  );
  const flag = (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3.5 14V2.5m0 0h8l-1.5 3 1.5 3h-8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  return (
    <div className="mt-6 flex justify-center">
      {signedIn ? (
        <button type="button" onClick={() => setOpen(true)} className={look}>
          {flag}
          {label}
        </button>
      ) : (
        <Link href={`/login?next=${encodeURIComponent(pathname || "/education")}`} className={look}>
          {flag}
          {label}
        </Link>
      )}
      {open && createPortal(<ComplaintDialog kind={kind} targetId={targetId} name={name} title={label} onClose={() => setOpen(false)} />, document.body)}
    </div>
  );
}

function ComplaintDialog({ kind, targetId, name, title, onClose }: { kind: Kind; targetId: string; name: string; title: string; onClose: () => void }) {
  const t = useT();
  const reasons = reasonsFor(t, kind);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string; ref: string } | null>(null);
  const text = details.trim();
  const tooShort = text.length < SUPPORT_LIMITS.bodyMin;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = async () => {
    if (!reason || tooShort || busy) return;
    setBusy(true);
    setError(null);
    const what = reasons.find((r) => r.value === reason)?.label ?? "";
    const subject = `${what}: ${name}`.slice(0, SUPPORT_LIMITS.subjectMax);
    try {
      const res = await fetch("/api/user/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "COMPLAINT", category: kind, targetType: kind, targetId, subject, body: text.slice(0, SUPPORT_LIMITS.bodyMax) }),
      });
      const d = (await res.json().catch(() => null)) as { ticket?: { id: string; ref: string }; error?: string } | null;
      if (!res.ok || !d?.ticket) {
        setError(serverText(t, d?.error) || t("edu.complain.failed", "Couldn't send it. Try again."));
        return;
      }
      setSent({ id: d.ticket.id, ref: d.ticket.ref });
    } catch {
      setError(t("edu.complain.network", "Network error. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div className="relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-[color:var(--color-surface)] rounded-t-2xl sm:rounded-2xl border border-[color:var(--color-border)] shadow-[var(--shadow-elevated)]">
        <div className="px-5 py-4 border-b border-[color:var(--color-border-soft)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>
            <p className="text-[12px] text-[color:var(--color-text-muted)] mt-0.5 break-words">{name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t("common.close", "Close")}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-[10px] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:bg-[color:var(--color-surface-hover)] disabled:opacity-50"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M4 4l8 8M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {sent ? (
          <div className="px-5 py-6" role="status">
            <p className="text-[15px] font-semibold">{t("edu.complain.sentTitle", "Thanks. Our team will look into it.")}</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
              {t("edu.complain.sentBody", "Your reference is {ref}. You'll get our replies under Help & support, and you can add to it there.", { ref: sent.ref })}
            </p>
            <div className="mt-5 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={onClose}>
                {t("common.close", "Close")}
              </Button>
              <Link href={`/support/${sent.id}`} className="flex-1">
                <Button className="w-full">{t("edu.complain.open", "Open it")}</Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="px-5 pt-4">
              <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)] mb-2">
                {t("edu.complain.whatsWrong", "What's wrong?")}
              </p>
              <div className="space-y-1.5" role="radiogroup">
                {reasons.map((r) => (
                  <label
                    key={r.value}
                    className={cn(
                      "flex items-start gap-3 rounded-[12px] border px-3.5 py-2.5 cursor-pointer transition-colors",
                      reason === r.value
                        ? "bg-[color:var(--color-brand-tint)] border-[color:var(--color-brand)]"
                        : "bg-[color:var(--color-surface)] border-[color:var(--color-border)] hover:border-[color:var(--color-border-strong)]",
                    )}
                  >
                    <input
                      type="radio"
                      name="edu-complaint-reason"
                      value={r.value}
                      checked={reason === r.value}
                      onChange={() => setReason(r.value)}
                      className="mt-1 accent-[color:var(--color-brand)]"
                    />
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium">{r.label}</p>
                      <p className="text-[11.5px] text-[color:var(--color-text-muted)] mt-0.5">{r.hint}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="px-5 pt-4">
              <label htmlFor="edu-complaint-details" className="block text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)] mb-1.5">
                {t("edu.complain.details", "What happened?")}
              </label>
              <textarea
                id="edu-complaint-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={4}
                maxLength={SUPPORT_LIMITS.bodyMax}
                placeholder={t("edu.complain.detailsPlaceholder", "When it happened and what you saw. Only our team reads this.")}
                className="block w-full rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2.5 text-[13.5px] leading-relaxed placeholder:text-[color:var(--color-text-subtle)] focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)] resize-none"
              />
              <p className="mt-1 text-[11px] text-[color:var(--color-text-subtle)]">
                {tooShort
                  ? t("edu.complain.minChars", "At least {n} characters.", { n: SUPPORT_LIMITS.bodyMin })
                  : t("edu.complain.private", "The teacher isn't told who sent it.")}
              </p>
              {error && (
                <p role="alert" className="mt-2 text-[13px] text-[color:var(--color-danger)]">
                  {error}
                </p>
              )}
            </div>

            <div className="px-5 py-4 border-t border-[color:var(--color-border-soft)] mt-3 flex gap-2 sticky bottom-0 frost-strong">
              <Button variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button variant="danger" className="flex-1" loading={busy} disabled={!reason || tooShort} onClick={() => void submit()}>
                {busy ? t("edu.complain.sending", "Sending…") : t("edu.complain.send", "Send")}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
