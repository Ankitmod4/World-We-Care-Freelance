"use client";

/**
 * One child's learning, for their parent (part 10, homeschooling):
 *  • the learning plan the parent keeps: goals, subjects, hours a week
 *    and notes, with this week's booked class hours set against it;
 *  • the report: courses with progress, upcoming classes, the latest
 *    classes with whether they joined, and assignments with their state.
 * Opened under the child on /education/family.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import type { childReport } from "@/lib/learning-progress";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "./locale-context";
import { EDU_FIELD, EDU_HINT, EDU_LABEL, EDU_SECTION_LABEL, formatWhen, useViewerZone } from "./edu-parts";
import { ProgressBar, ProgressBlock, RecordedBadge, SkeletonLines, eduFetch } from "./edu-extra-parts";
import { ChildConsents } from "./edu-child-consents";

type Report = Awaited<ReturnType<typeof childReport>>;

const TEXTAREA =
  "w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[14px] leading-relaxed outline-none focus:border-[color:var(--color-brand)]";
const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function ChildLearning({ childId, childName, notify }: { childId: string; childName: string; notify: (m: string) => void }) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const base = `/api/user/education/students/${encodeURIComponent(childId)}`;
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [goals, setGoals] = useState("");
  const [subjects, setSubjects] = useState("");
  const [hours, setHours] = useState("");
  const [notes, setNotes] = useState("");
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Bumped to load the report again (after consent is withdrawn). */
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    void eduFetch<Report>(t, `${base}/report`).then((r) => {
      if (!alive) return;
      if (r.ok && r.data) setReport(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, reload]);

  const startEdit = () => {
    if (!report) return;
    setGoals(report.plan.goals ?? "");
    setSubjects(report.plan.subjects ?? "");
    setHours(report.plan.hoursPerWeek ? String(report.plan.hoursPerWeek) : "");
    setNotes(report.plan.notes ?? "");
    setShared(report.plan.shared);
    setEditing(true);
    setError(null);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await eduFetch<Report>(t, `${base}/plan`, {
      method: "PUT",
      body: { goals: goals.trim() || null, subjects: subjects.trim() || null, hoursPerWeek: hours.trim() ? Number(hours) : null, notes: notes.trim() || null, shared },
    });
    setBusy(false);
    if (!r.ok || !r.data) return setError(r.error);
    setReport(r.data);
    setEditing(false);
    notify(t("edu.plan.saved", "Plan saved."));
  };

  /** "Let this child's teachers see the plan", saved on its own. */
  const toggleShared = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    const r = await eduFetch<Report>(t, `${base}/plan`, { method: "PUT", body: { shared: next } });
    setBusy(false);
    if (!r.ok || !r.data) return notify(r.error ?? t("edu.actionFailed", "That didn't work. Try again."));
    setReport(r.data);
    notify(
      next
        ? t("edu.plan.sharedOn", "{name}'s teachers can now see the plan.", { name: childName })
        : t("edu.plan.sharedOff", "The plan is private again."),
    );
  };

  if (!report) {
    return (
      <div className="mt-3 border-t border-[color:var(--color-border-soft)] pt-3">
        {error ? <p className="text-[13px] text-[color:var(--color-danger-ink)]">{error}</p> : <SkeletonLines n={3} />}
      </div>
    );
  }

  const { plan } = report;
  const hasPlan = !!(plan.goals || plan.subjects || plan.hoursPerWeek || plan.notes);
  const activeCourses = report.courses.filter((c) => c.status === "ACTIVE");
  const when = (iso: string) => formatWhen(iso, zone, locale);

  return (
    <div className="mt-3 space-y-5 border-t border-[color:var(--color-border-soft)] pt-4">
      {/* The plan */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em]">
            {t("edu.plan.title", "{name}'s learning plan", { name: childName })}
          </h3>
          {!editing && (
            <Button size="sm" variant="secondary" onClick={startEdit}>
              {hasPlan ? t("edu.plan.edit", "Edit plan") : t("edu.plan.create", "Make a plan")}
            </Button>
          )}
        </div>
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="mt-2 space-y-3"
          >
            <div>
              <label htmlFor={`goals-${childId}`} className={EDU_LABEL}>
                {t("edu.plan.goals", "Goals")}
              </label>
              <textarea
                id={`goals-${childId}`}
                rows={3}
                maxLength={3000}
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder={t("edu.plan.goalsPlaceholder", "What should they be able to do by the end of the term?")}
                className={TEXTAREA}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <div>
                <label htmlFor={`subjects-${childId}`} className={EDU_LABEL}>
                  {t("edu.plan.subjects", "Subjects")}
                </label>
                <input
                  id={`subjects-${childId}`}
                  maxLength={300}
                  value={subjects}
                  onChange={(e) => setSubjects(e.target.value)}
                  placeholder={t("edu.plan.subjectsPlaceholder", "Maths, reading, science")}
                  className={EDU_FIELD}
                />
              </div>
              <div>
                <label htmlFor={`hours-${childId}`} className={EDU_LABEL}>
                  {t("edu.plan.hours", "Hours a week")}
                </label>
                <input
                  id={`hours-${childId}`}
                  type="number"
                  min={1}
                  max={60}
                  inputMode="numeric"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  className={EDU_FIELD}
                />
              </div>
            </div>
            <div>
              <label htmlFor={`notes-${childId}`} className={EDU_LABEL}>
                {t("edu.plan.notes", "Notes")}
              </label>
              <textarea
                id={`notes-${childId}`}
                rows={3}
                maxLength={3000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={TEXTAREA}
              />
            </div>
            <label className="flex items-start gap-2.5 text-[13px] leading-snug">
              <input
                type="checkbox"
                checked={shared}
                onChange={(e) => setShared(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
              />
              <span>
                {t("edu.plan.share", "Let this child's teachers see the plan")}
                <span className={EDU_HINT}>{t("edu.plan.shareHint", "Teachers of {name}'s courses see it next to their progress. Otherwise only you see it.", { name: childName })}</span>
              </span>
            </label>
            {error && (
              <p role="alert" className="text-[12.5px] text-[color:var(--color-danger-ink)]">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setEditing(false)}>
                {t("edu.cancel", "Cancel")}
              </Button>
              <Button type="submit" size="sm" loading={busy}>
                {t("edu.plan.save", "Save plan")}
              </Button>
            </div>
          </form>
        ) : hasPlan ? (
          <dl className="mt-2 grid gap-3 text-[13.5px] sm:grid-cols-2">
            {plan.goals && (
              <div className="sm:col-span-2">
                <dt className={EDU_SECTION_LABEL}>{t("edu.plan.goals", "Goals")}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed">{plan.goals}</dd>
              </div>
            )}
            {plan.subjects && (
              <div>
                <dt className={EDU_SECTION_LABEL}>{t("edu.plan.subjects", "Subjects")}</dt>
                <dd className="mt-0.5 break-words">{plan.subjects}</dd>
              </div>
            )}
            {plan.hoursPerWeek !== null && (
              <div>
                <dt className={EDU_SECTION_LABEL}>{t("edu.plan.thisWeek", "Class hours in the next 7 days")}</dt>
                <dd className="mt-1 space-y-1">
                  <span className="block tabular-nums">
                    {t("edu.plan.hoursOf", "{h} of {plan} hours planned", { h: report.hoursThisWeek, plan: plan.hoursPerWeek })}
                  </span>
                  <ProgressBar
                    percent={(report.hoursThisWeek / plan.hoursPerWeek) * 100}
                    label={t("edu.plan.hoursOf", "{h} of {plan} hours planned", { h: report.hoursThisWeek, plan: plan.hoursPerWeek })}
                  />
                </dd>
              </div>
            )}
            {plan.notes && (
              <div className="sm:col-span-2">
                <dt className={EDU_SECTION_LABEL}>{t("edu.plan.notes", "Notes")}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed">{plan.notes}</dd>
              </div>
            )}
          </dl>
        ) : (
          <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.plan.none", "Homeschooling? Write down goals, subjects and how many hours a week to aim for, and keep track here.")}
          </p>
        )}
        {!editing && hasPlan && (
          <label className="mt-3 flex items-start gap-2.5 text-[13px] leading-snug">
            <input
              type="checkbox"
              checked={plan.shared}
              disabled={busy}
              onChange={(e) => void toggleShared(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
            />
            <span>
              {t("edu.plan.share", "Let this child's teachers see the plan")}
              <span className={EDU_HINT}>
                {plan.shared ? t("edu.plan.sharedNote", "Their teachers can see this plan.") : t("edu.plan.privateNote", "Only you see this plan.")}
              </span>
            </span>
          </label>
        )}
      </section>

      {/* Courses and progress */}
      <section>
        <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{t("edu.report.courses", "Courses")}</h3>
        {report.courses.length === 0 ? (
          <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.report.noCourses", "Not in any course yet.")}{" "}
            <Link href="/education/courses" className="font-semibold text-[color:var(--color-brand)] hover:underline">
              {t("edu.home.browseAll", "Browse all courses")}
            </Link>
          </p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {report.courses.map((c) => (
              <li key={c.enrollmentId} className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
                <Link
                  href={`/education/courses/${encodeURIComponent(c.course.slug)}`}
                  className="block break-words text-[13.5px] font-semibold hover:text-[color:var(--color-brand)]"
                >
                  {c.course.title}
                </Link>
                <p className="text-[12px] text-[color:var(--color-text-muted)]">
                  {t("edu.report.with", "With {name}", { name: c.course.teacher })}
                  {c.status !== "ACTIVE" && ` · ${t("edu.history.left", "Left")}`}
                </p>
                {c.progress && c.status === "ACTIVE" && (
                  <div className="mt-2">
                    <ProgressBlock progress={c.progress} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {activeCourses.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Upcoming */}
          <section>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{t("edu.learning.upcoming", "Upcoming classes")}</h3>
            {report.upcoming.length === 0 ? (
              <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">{t("edu.learning.noUpcoming", "No classes coming up.")}</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {report.upcoming.slice(0, 8).map((s) => (
                  <li key={s.id} className="rounded-[10px] bg-[color:var(--color-surface-muted)] px-3 py-2">
                    <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
                      <span className="min-w-0 break-words">{s.title}</span>
                      {s.recorded && <RecordedBadge />}
                    </p>
                    <p className="text-[12px] text-[color:var(--color-text-muted)]">
                      <span className="tabular-nums">{when(s.startsAt)}</span> · {s.course.title}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Attendance */}
          <section>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{t("edu.report.attendance", "Recent classes")}</h3>
            {report.attendance.length === 0 ? (
              <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">{t("edu.report.noneYet", "No classes have taken place yet.")}</p>
            ) : (
              <ul className="mt-2 divide-y divide-[color:var(--color-border-soft)]">
                {report.attendance.slice(0, 10).map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-[13px]">
                    <span className="min-w-0 flex-1 basis-[160px]">
                      <span className="block break-words font-medium">{a.title}</span>
                      <span className="block text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">{when(a.startsAt)}</span>
                    </span>
                    {a.attended ? (
                      <span className={`${PILL} bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]`}>
                        {t("edu.report.joined", "Joined")}
                      </span>
                    ) : a.ended ? (
                      <span className={`${PILL} bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]`}>
                        {t("edu.report.missed", "Missed")}
                      </span>
                    ) : (
                      <span className={`${PILL} bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]`}>
                        {t("edu.report.onNow", "On now")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Work */}
      {report.assignments.length > 0 && (
        <section>
          <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{t("edu.report.work", "Assignments and quizzes")}</h3>
          <ul className="mt-2 divide-y divide-[color:var(--color-border-soft)]">
            {report.assignments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 text-[13px]">
                <span className="min-w-0 flex-1 basis-[180px]">
                  <Link
                    href={`/education/courses/${encodeURIComponent(a.course.slug)}/assignments`}
                    className="block break-words font-medium hover:text-[color:var(--color-brand)]"
                  >
                    {a.title}
                  </Link>
                  <span className="block text-[11.5px] text-[color:var(--color-text-subtle)]">
                    {a.kind === "QUIZ" ? t("edu.assign.quiz", "Quiz") : t("edu.assign.assignment", "Assignment")} · {a.course.title}
                    {a.dueAt && <> · {t("edu.assign.due", "Due {when}", { when: when(a.dueAt) })}</>}
                  </span>
                </span>
                {a.state === "REVIEWED" ? (
                  <span className={`${PILL} bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]`}>
                    {a.score !== null && a.maxPoints
                      ? t("edu.assign.markShort", "{s}/{n}", { s: a.score, n: a.maxPoints })
                      : t("edu.assign.marked", "Marked")}
                  </span>
                ) : a.state === "SUBMITTED" ? (
                  <span className={`${PILL} bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]`}>
                    {t("edu.assign.handedInPill", "Handed in")}
                  </span>
                ) : a.state === "MISSED" ? (
                  <span className={`${PILL} bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]`}>
                    {t("edu.report.overdue", "Overdue")}
                  </span>
                ) : (
                  <span className={`${PILL} bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]`}>
                    {t("edu.report.toDo", "To do")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ChildConsents childId={childId} childName={childName} notify={notify} onChanged={() => setReload((n) => n + 1)} />
    </div>
  );
}
