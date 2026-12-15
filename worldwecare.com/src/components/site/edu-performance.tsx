"use client";

/**
 * "How the course is doing" on the teacher's dashboard (part 10):
 * students, classes held and how many came, assignments handed in and
 * marked, the rating, and the money the course brought in (course fees
 * and donations, after refunds, before the payout fee). Earnings and
 * payouts for the whole account live under Settings → Payouts.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import type { coursePerformance } from "@/lib/learning-progress";
import { useLocale, useT } from "./locale-context";
import { EDU_CARD, EDU_SECTION_LABEL, formatPrice, formatWhen, useViewerZone } from "./edu-parts";
import { ProgressBar, SkeletonLines, Stars, eduFetch } from "./edu-extra-parts";

type Perf = Awaited<ReturnType<typeof coursePerformance>>;

export function EduPerformance({ courseId, slug }: { courseId: string; slug: string }) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const [data, setData] = useState<Perf | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showClasses, setShowClasses] = useState(false);

  useEffect(() => {
    let alive = true;
    void eduFetch<Perf>(t, `/api/user/education/courses/${encodeURIComponent(courseId)}/performance`).then((r) => {
      if (!alive) return;
      if (r.ok && r.data) setData(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  return (
    <section className={`${EDU_CARD} mt-4 p-5`} aria-busy={!data}>
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.perf.title", "How the course is doing")}</h2>
      {!data ? (
        error ? (
          <p className="mt-2 text-[13px] text-[color:var(--color-danger-ink)]">{error}</p>
        ) : (
          <div className="mt-3">
            <SkeletonLines n={2} />
          </div>
        )
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={t("edu.perf.students", "Students")} value={String(data.students.active)}>
              {data.students.children > 0 &&
                (data.students.children === 1
                  ? t("edu.perf.oneChild", "1 child")
                  : t("edu.perf.children", "{n} children", { n: data.students.children }))}
            </Stat>
            <Stat label={t("edu.perf.classesHeld", "Classes held")} value={`${data.classes.held}/${data.classes.total}`} />
            <Stat
              label={t("edu.perf.attendance", "Average attendance")}
              value={data.classes.averageAttendance === null ? "–" : `${data.classes.averageAttendance}%`}
            />
            <Stat label={t("edu.perf.rating", "Rating")} value={data.rating.average === null ? "–" : data.rating.average.toFixed(1)}>
              {data.rating.average !== null ? (
                <span className="inline-flex flex-wrap items-center gap-1.5 text-[11.5px] text-[color:var(--color-text-muted)]">
                  <Stars value={data.rating.average} size={11} />
                  <span className="tabular-nums">
                    {data.rating.count === 1
                      ? t("edu.perf.oneReview", "1 review")
                      : t("edu.perf.nReviews", "{n} reviews", { n: data.rating.count })}
                  </span>
                </span>
              ) : (
                <span className="text-[11.5px] text-[color:var(--color-text-muted)]">{t("edu.perf.noReviews", "No reviews yet")}</span>
              )}
            </Stat>
          </dl>

          <p className="mt-3 text-[12px] text-[color:var(--color-text-muted)]">
            {t("edu.perf.studentsLine", "{ever} enrolled so far · {left} left · {removed} removed · {paid} paid places", {
              ever: data.students.everEnrolled,
              left: data.students.left,
              removed: data.students.removed,
              paid: data.students.paid,
            })}
          </p>

          {/* Money */}
          <div className="mt-4 rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
            <p className={EDU_SECTION_LABEL}>{t("edu.perf.earnings", "Earnings from this course")}</p>
            <dl className="mt-2 grid grid-cols-1 gap-2 text-[13px] sm:grid-cols-3">
              <div>
                <dt className="text-[12px] text-[color:var(--color-text-muted)]">{t("edu.perf.fees", "Course fees")}</dt>
                <dd className="text-[16px] font-semibold tabular-nums">{formatPrice(data.earnings.fees.cents, data.currency, locale)}</dd>
                <dd className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                  {t("edu.perf.nPayments", "{n} payments", { n: data.earnings.fees.count })}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[color:var(--color-text-muted)]">{t("edu.perf.donations", "Donations")}</dt>
                <dd className="text-[16px] font-semibold tabular-nums">{formatPrice(data.earnings.donations.cents, data.currency, locale)}</dd>
                <dd className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                  {t("edu.perf.nPayments", "{n} payments", { n: data.earnings.donations.count })}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[color:var(--color-text-muted)]">{t("edu.perf.refunded", "Refunded")}</dt>
                <dd className="text-[16px] font-semibold tabular-nums text-[color:var(--color-text-muted)]">
                  {formatPrice(data.earnings.refunded.cents, data.currency, locale)}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-[11.5px] text-[color:var(--color-text-subtle)]">
              {t("edu.perf.moneyNote", "After refunds, before the payout fee.")}{" "}
              <Link href="/settings/payouts" className="font-semibold text-[color:var(--color-brand)] hover:underline">
                {t("edu.perf.payouts", "Your balance and payouts")}
              </Link>
            </p>
          </div>

          {/* Assignments */}
          {data.assignments.length > 0 && (
            <div className="mt-4">
              <p className={EDU_SECTION_LABEL}>{t("edu.report.work", "Assignments and quizzes")}</p>
              <ul className="mt-2 divide-y divide-[color:var(--color-border-soft)]">
                {data.assignments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 text-[13px]">
                    <span className="min-w-0 flex-1 basis-[160px] break-words font-medium">{a.title}</span>
                    <span className="tabular-nums text-[12px] text-[color:var(--color-text-muted)]">
                      {t("edu.perf.assignLine", "{s} handed in · {r} marked", { s: a.submitted, r: a.reviewed })}
                      {a.averageScore !== null && ` · ${t("edu.progress.average", "Average mark {s}%", { s: a.averageScore })}`}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href={`/education/courses/${encodeURIComponent(slug)}/assignments`}
                className="mt-1 inline-block text-[12.5px] font-semibold text-[color:var(--color-brand)] hover:underline"
              >
                {t("edu.perf.toAssignments", "Mark work")}
              </Link>
            </div>
          )}

          {/* Per class */}
          {data.classes.held > 0 && (
            <div className="mt-4">
              <button
                type="button"
                aria-expanded={showClasses}
                onClick={() => setShowClasses((v) => !v)}
                className="text-[12.5px] font-semibold text-[color:var(--color-brand)] hover:underline"
              >
                {showClasses ? t("edu.perf.hideClasses", "Hide attendance per class") : t("edu.perf.showClasses", "Attendance per class")}
              </button>
              {showClasses && (
                <ul className="mt-2 space-y-2">
                  {data.classes.list
                    .filter((c) => c.held)
                    .map((c) => (
                      <li key={c.id} className="text-[13px]">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                          <Link
                            href={`/education/courses/${encodeURIComponent(slug)}/classes/${encodeURIComponent(c.id)}`}
                            className="min-w-0 break-words font-medium hover:text-[color:var(--color-brand)]"
                          >
                            {c.title}
                          </Link>
                          <span className="tabular-nums text-[12px] text-[color:var(--color-text-muted)]">
                            {t("edu.perf.classLine", "{n} of {total} came · {m} messages", {
                              n: c.attended,
                              total: data.students.active,
                              m: c.messages,
                            })}
                          </span>
                        </div>
                        <p className="text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">{formatWhen(c.startsAt, zone, locale)}</p>
                        <div className="mt-1">
                          <ProgressBar
                            percent={data.students.active ? (c.attended / data.students.active) * 100 : 0}
                            label={t("edu.perf.classLine", "{n} of {total} came · {m} messages", {
                              n: c.attended,
                              total: data.students.active,
                              m: c.messages,
                            })}
                          />
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Stat({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-[12px] bg-[color:var(--color-surface-muted)] px-3 py-2.5">
      <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{label}</dt>
      <dd className="mt-0.5 text-[20px] font-semibold leading-tight tabular-nums">{value}</dd>
      {children && <dd className="mt-0.5 text-[11.5px] text-[color:var(--color-text-subtle)]">{children}</dd>}
    </div>
  );
}
