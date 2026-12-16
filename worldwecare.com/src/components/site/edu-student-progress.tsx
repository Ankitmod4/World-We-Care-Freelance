"use client";

/**
 * "Progress by student" on the teacher's course dashboard (part 10):
 * per learner with a place, attendance (of the classes they could
 * attend), work handed in and marked with the average mark, lessons
 * done, when they last joined a class, and their learning plan when
 * they (or a child's parent) let their teachers see it.
 * GET /api/user/education/courses/[id]/student-progress.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import type { StudentProgressRow } from "@/lib/student-progress";
import { timeAgo } from "@/lib/time-ago";
import { useT } from "./locale-context";
import { EDU_CARD, EDU_SECTION_LABEL, EduAvatar } from "./edu-parts";
import { ProgressBar, SkeletonLines, eduFetch } from "./edu-extra-parts";

export function EduStudentProgress({ courseId }: { courseId: string }) {
  const t = useT();
  const [rows, setRows] = useState<StudentProgressRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    void eduFetch<{ students: StudentProgressRow[] }>(t, `/api/user/education/courses/${encodeURIComponent(courseId)}/student-progress`).then((r) => {
      if (!alive) return;
      if (r.ok && r.data) setRows(r.data.students);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, attempt]);

  return (
    <section className={`${EDU_CARD} mt-4 p-5`} aria-busy={!rows && !error}>
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.sp.title", "Progress by student")}</h2>
      <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
        {t("edu.sp.intro", "Attendance counts only the classes each learner could join. Learning plans show when the learner or their parent shares them.")}
      </p>
      {!rows ? (
        error ? (
          <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">
            {error}{" "}
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-medium text-[color:var(--color-brand)] hover:underline">
              {t("edu.retry", "Try again")}
            </button>
          </p>
        ) : (
          <div className="mt-3">
            <SkeletonLines n={3} />
          </div>
        )
      ) : rows.length === 0 ? (
        <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">{t("edu.sp.none", "No students yet.")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {rows.map((r) => (
            <StudentRow key={r.enrollmentId} r={r} />
          ))}
        </ul>
      )}
    </section>
  );
}

function StudentRow({ r }: { r: StudentProgressRow }) {
  const t = useT();
  const [planOpen, setPlanOpen] = useState(false);
  const a = r.attendance;
  const w = r.work;
  return (
    <li className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
      <div className="flex flex-wrap items-center gap-3">
        <EduAvatar name={r.name} url={r.avatarUrl} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="break-words text-[13.5px] font-semibold">{r.name}</p>
          <p className="text-[12px] text-[color:var(--color-text-muted)]">
            {r.parent ? (
              <>
                {r.childAge !== null
                  ? t("edu.family.rosterChildAge", "Child, age {age}", { age: r.childAge })
                  : t("edu.family.rosterChild", "Child")}
                <span aria-hidden> · </span>
                {t("edu.family.rosterParent", "parent:")}{" "}
                <Link href={`/u/${r.parent.id}`} className="font-medium hover:text-[color:var(--color-brand)]">
                  {r.parent.name}
                </Link>
              </>
            ) : (
              t("edu.manage.enrolledAgo", "Enrolled {when}", { when: timeAgo(t, r.enrolledAt) })
            )}
          </p>
        </div>
        {r.plan && (
          <button
            type="button"
            aria-expanded={planOpen}
            onClick={() => setPlanOpen((v) => !v)}
            className="inline-flex h-8 shrink-0 items-center rounded-full border border-[color:var(--color-border)] px-3 text-[12.5px] font-medium transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]"
          >
            {planOpen ? t("edu.sp.hidePlan", "Hide learning plan") : t("edu.sp.showPlan", "Learning plan")}
          </button>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[12.5px] sm:grid-cols-4">
        <div className="min-w-0">
          <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.sp.attendance", "Attendance")}</dt>
          <dd className="mt-0.5 text-[15px] font-semibold tabular-nums">{a.rate === null ? "–" : `${a.rate}%`}</dd>
          <dd className="tabular-nums text-[11.5px] text-[color:var(--color-text-subtle)]">
            {t("edu.sp.attendedOf", "{n} of {held} classes", { n: a.attended, held: a.held })}
          </dd>
          {a.rate !== null && (
            <dd className="mt-1">
              <ProgressBar percent={a.rate} label={t("edu.sp.attendance", "Attendance")} />
            </dd>
          )}
        </div>
        <div className="min-w-0">
          <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.sp.work", "Work")}</dt>
          <dd className="mt-0.5 text-[15px] font-semibold tabular-nums">{w.set ? `${w.submitted}/${w.set}` : "–"}</dd>
          <dd className="text-[11.5px] text-[color:var(--color-text-subtle)]">
            {t("edu.sp.workLine", "{s} handed in · {g} marked", { s: w.submitted, g: w.graded })}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.sp.average", "Average mark")}</dt>
          <dd className="mt-0.5 text-[15px] font-semibold tabular-nums">{w.averageGrade === null ? "–" : `${w.averageGrade}%`}</dd>
          {r.lessons.total > 0 && (
            <dd className="text-[11.5px] text-[color:var(--color-text-subtle)]">
              {t("edu.sp.lessons", "{n} of {total} lessons done", { n: r.lessons.done, total: r.lessons.total })}
            </dd>
          )}
        </div>
        <div className="min-w-0">
          <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.sp.last", "Last attended")}</dt>
          <dd className="mt-0.5 break-words text-[13px] font-medium">
            {a.lastAttendedAt ? timeAgo(t, a.lastAttendedAt) : t("edu.sp.never", "Not yet")}
          </dd>
        </div>
      </dl>

      {planOpen && r.plan && (
        <div className="mt-3 rounded-[12px] bg-[color:var(--color-surface-muted)] p-3">
          <p className={EDU_SECTION_LABEL}>
            {r.parent ? t("edu.sp.planByParent", "Learning plan, shared by their parent") : t("edu.sp.planShared", "Learning plan, shared with you")}
          </p>
          <dl className="mt-2 grid gap-2 text-[13px] sm:grid-cols-2">
            {r.plan.goals && (
              <div className="sm:col-span-2">
                <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.plan.goals", "Goals")}</dt>
                <dd className="whitespace-pre-wrap break-words leading-relaxed">{r.plan.goals}</dd>
              </div>
            )}
            {r.plan.subjects && (
              <div>
                <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.plan.subjects", "Subjects")}</dt>
                <dd className="break-words">{r.plan.subjects}</dd>
              </div>
            )}
            {r.plan.hoursPerWeek !== null && (
              <div>
                <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.plan.hours", "Hours a week")}</dt>
                <dd className="tabular-nums">{r.plan.hoursPerWeek}</dd>
              </div>
            )}
            {r.plan.notes && (
              <div className="sm:col-span-2">
                <dt className="text-[11.5px] font-medium text-[color:var(--color-text-muted)]">{t("edu.plan.notes", "Notes")}</dt>
                <dd className="whitespace-pre-wrap break-words leading-relaxed">{r.plan.notes}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </li>
  );
}
