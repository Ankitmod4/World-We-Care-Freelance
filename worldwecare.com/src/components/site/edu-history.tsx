"use client";

/**
 * "History" on /education/learning (part 10): every place the account
 * has held on a course (ended ones too, with how far the learner got),
 * and every payment made for a course: course fees and donations to the
 * teacher, with refunds shown.
 */

import { useState } from "react";
import Link from "next/link";
import type { learningHistory } from "@/lib/learning-progress";
import { useLocale, useT } from "./locale-context";
import { EDU_CARD, formatPrice } from "./edu-parts";
import { CompletionPill } from "./edu-extra-parts";
import { LocalDate } from "./edu-material-parts";

type History = Awaited<ReturnType<typeof learningHistory>>;

const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold";

function tab(on: boolean): string {
  return (
    "inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-[13px] font-medium transition-colors " +
    (on
      ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

export function EduHistory({ history, learnerFilter }: { history: History; learnerFilter: string | null }) {
  const t = useT();
  const { locale } = useLocale();
  const [view, setView] = useState<"places" | "payments">("places");
  const places = learnerFilter ? history.enrollments.filter((e) => e.learner.key === learnerFilter) : history.enrollments;
  const courseHref = (slug: string | null) => (slug ? `/education/courses/${encodeURIComponent(slug)}` : null);

  return (
    <section className="mt-8" id="history">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("edu.history.title", "History")}</h2>
          <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.history.intro", "Every course you or your children have been in, and what you've paid.")}
          </p>
        </div>
        <div role="group" aria-label={t("edu.history.title", "History")} className="flex gap-1.5">
          <button type="button" aria-pressed={view === "places"} onClick={() => setView("places")} className={tab(view === "places")}>
            {t("edu.history.places", "Courses")}
          </button>
          <button type="button" aria-pressed={view === "payments"} onClick={() => setView("payments")} className={tab(view === "payments")}>
            {t("edu.history.payments", "Payments")}
          </button>
        </div>
      </div>

      {view === "places" ? (
        places.length === 0 ? (
          <div className={`${EDU_CARD} p-6 text-center text-[13.5px] text-[color:var(--color-text-muted)]`}>
            {t("edu.history.noPlaces", "No courses yet.")}
          </div>
        ) : (
          <ul className={`${EDU_CARD} divide-y divide-[color:var(--color-border-soft)] overflow-hidden`}>
            {places.map((e) => {
              const href = courseHref(e.course.slug);
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-[200px]">
                    {href && e.course.status !== "REMOVED" ? (
                      <Link href={href} className="block break-words text-[13.5px] font-semibold hover:text-[color:var(--color-brand)]">
                        {e.course.title}
                      </Link>
                    ) : (
                      <span className="block break-words text-[13.5px] font-semibold">{e.course.title}</span>
                    )}
                    <span className="block text-[12px] text-[color:var(--color-text-muted)]">
                      {e.learner.name ?? t("edu.family.you", "You")} · <LocalDate iso={e.enrolledAt} />
                      {e.endedAt && (
                        <>
                          {" – "}
                          <LocalDate iso={e.endedAt} />
                        </>
                      )}
                      {e.paid && ` · ${t("edu.history.paidPlace", "Paid place")}`}
                    </span>
                    {e.removedReason && (
                      <span className="block text-[12px] text-[color:var(--color-danger-ink)]">
                        {t("edu.session.reason", "Reason: {reason}", { reason: e.removedReason })}
                      </span>
                    )}
                  </div>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {e.status === "ACTIVE" ? (
                      e.progress && <CompletionPill status={e.progress.status} />
                    ) : e.status === "CANCELLED" ? (
                      <span className={`${PILL} bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]`}>
                        {t("edu.history.left", "Left")}
                      </span>
                    ) : (
                      <span className={`${PILL} bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]`}>
                        {t("edu.history.removed", "Removed by the teacher")}
                      </span>
                    )}
                    {e.progress && e.progress.classesHeld > 0 && (
                      <span className="text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                        {t("edu.history.attendedShort", "{a}/{h} classes", { a: e.progress.attended, h: e.progress.classesHeld })}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )
      ) : history.payments.length === 0 ? (
        <div className={`${EDU_CARD} p-6 text-center text-[13.5px] text-[color:var(--color-text-muted)]`}>
          {t("edu.history.noPayments", "No payments for courses yet.")}
        </div>
      ) : (
        <ul className={`${EDU_CARD} divide-y divide-[color:var(--color-border-soft)] overflow-hidden`}>
          {history.payments.map((p) => {
            const href = p.course ? courseHref(p.course.slug) : null;
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <div className="min-w-0 flex-1 basis-[200px]">
                  <span className="block text-[12px] font-semibold text-[color:var(--color-text-muted)]">
                    {p.purpose === "COURSE_FEE" ? t("edu.history.fee", "Course fee") : t("edu.history.donation", "Donation to the teacher")}
                  </span>
                  {href ? (
                    <Link href={href} className="block break-words text-[13.5px] font-semibold hover:text-[color:var(--color-brand)]">
                      {p.course?.title}
                    </Link>
                  ) : (
                    <span className="block break-words text-[13.5px] font-semibold">{p.course?.title}</span>
                  )}
                  <span className="block text-[12px] text-[color:var(--color-text-subtle)]">
                    <LocalDate iso={p.at} />
                  </span>
                </div>
                <div className="text-right">
                  <span
                    className={
                      "block text-[14px] font-semibold tabular-nums " +
                      (p.status === "REFUNDED" && p.refundedCents >= p.amountCents ? "line-through text-[color:var(--color-text-muted)]" : "")
                    }
                  >
                    {formatPrice(p.amountCents, p.currency, locale)}
                  </span>
                  {p.refundedCents > 0 && (
                    <span className="block text-[11.5px] font-semibold text-[color:var(--color-success-ink)]">
                      {p.refundedCents >= p.amountCents
                        ? t("edu.history.refunded", "Refunded")
                        : t("edu.history.partRefund", "{amount} refunded", { amount: formatPrice(p.refundedCents, p.currency, locale) })}
                    </span>
                  )}
                  {p.status === "DISPUTED" && (
                    <span className="block text-[11.5px] font-semibold text-[color:var(--color-warning-ink)]">
                      {t("edu.history.disputed", "Disputed with your bank")}
                    </span>
                  )}
                  {p.status !== "DISPUTED" && p.refundedCents < p.amountCents && (
                    <Link
                      href={`/support/new?kind=DISPUTE&targetType=DONATION&targetId=${encodeURIComponent(p.id)}`}
                      className="block text-[11.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                    >
                      {t("edu.history.askRefund", "Ask for a refund")}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
