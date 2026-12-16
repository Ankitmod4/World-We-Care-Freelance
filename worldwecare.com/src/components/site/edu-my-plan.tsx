"use client";

/**
 * "My learning plan" on /education/learning (adults): goals, subjects,
 * hours a week and notes, kept by the member, with "Let my teachers see
 * it". Private until they tick that; then the teachers of the courses
 * they're on see it on their student list.
 * GET/PUT /api/user/education/learning/plan.
 */

import { useEffect, useState } from "react";
import type { PlanDto } from "@/lib/learning-plans";
import { Button } from "@/components/ui/button";
import { useT } from "./locale-context";
import { EDU_CARD, EDU_FIELD, EDU_HINT, EDU_LABEL, EDU_SECTION_LABEL } from "./edu-parts";
import { SkeletonLines, eduFetch } from "./edu-extra-parts";

const TEXTAREA =
  "w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[14px] leading-relaxed outline-none focus:border-[color:var(--color-brand)]";
const PLAN_URL = "/api/user/education/learning/plan";

export function EduMyPlan({ notify }: { notify: (m: string) => void }) {
  const t = useT();
  const [plan, setPlan] = useState<PlanDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [goals, setGoals] = useState("");
  const [subjects, setSubjects] = useState("");
  const [hours, setHours] = useState("");
  const [notes, setNotes] = useState("");
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void eduFetch<{ plan: PlanDto }>(t, PLAN_URL).then((r) => {
      if (!alive) return;
      if (r.ok && r.data) setPlan(r.data.plan);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startEdit = () => {
    if (!plan) return;
    setGoals(plan.goals ?? "");
    setSubjects(plan.subjects ?? "");
    setHours(plan.hoursPerWeek ? String(plan.hoursPerWeek) : "");
    setNotes(plan.notes ?? "");
    setShared(plan.shared);
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await eduFetch<{ plan: PlanDto }>(t, PLAN_URL, {
      method: "PUT",
      body: { goals: goals.trim() || null, subjects: subjects.trim() || null, hoursPerWeek: hours.trim() ? Number(hours) : null, notes: notes.trim() || null, shared },
    });
    setBusy(false);
    if (!r.ok || !r.data) return setError(r.error);
    setPlan(r.data.plan);
    setEditing(false);
    notify(t("edu.plan.saved", "Plan saved."));
  };

  const toggleShared = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    const r = await eduFetch<{ plan: PlanDto }>(t, PLAN_URL, { method: "PUT", body: { shared: next } });
    setBusy(false);
    if (!r.ok || !r.data) return notify(r.error ?? t("edu.actionFailed", "That didn't work. Try again."));
    setPlan(r.data.plan);
    notify(next ? t("edu.myPlan.sharedOn", "Your teachers can now see your plan.") : t("edu.myPlan.sharedOff", "Your plan is private again."));
  };

  const hasPlan = !!plan && !!(plan.goals || plan.subjects || plan.hoursPerWeek || plan.notes);

  return (
    <section className="mb-8" aria-busy={!plan && !error}>
      <div className={`${EDU_CARD} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("edu.myPlan.title", "My learning plan")}</h2>
          {plan && !editing && (
            <Button size="sm" variant="secondary" onClick={startEdit}>
              {hasPlan ? t("edu.plan.edit", "Edit plan") : t("edu.plan.create", "Make a plan")}
            </Button>
          )}
        </div>

        {!plan ? (
          error ? (
            <p className="mt-2 text-[13px] text-[color:var(--color-danger-ink)]">{error}</p>
          ) : (
            <div className="mt-3">
              <SkeletonLines n={2} />
            </div>
          )
        ) : editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="mt-3 space-y-3"
          >
            <div>
              <label htmlFor="my-plan-goals" className={EDU_LABEL}>
                {t("edu.plan.goals", "Goals")}
              </label>
              <textarea
                id="my-plan-goals"
                rows={3}
                maxLength={3000}
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder={t("edu.myPlan.goalsPlaceholder", "What do you want to be able to do?")}
                className={TEXTAREA}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <div>
                <label htmlFor="my-plan-subjects" className={EDU_LABEL}>
                  {t("edu.plan.subjects", "Subjects")}
                </label>
                <input
                  id="my-plan-subjects"
                  maxLength={300}
                  value={subjects}
                  onChange={(e) => setSubjects(e.target.value)}
                  placeholder={t("edu.myPlan.subjectsPlaceholder", "Spanish, guitar, first aid")}
                  className={EDU_FIELD}
                />
              </div>
              <div>
                <label htmlFor="my-plan-hours" className={EDU_LABEL}>
                  {t("edu.plan.hours", "Hours a week")}
                </label>
                <input
                  id="my-plan-hours"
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
              <label htmlFor="my-plan-notes" className={EDU_LABEL}>
                {t("edu.plan.notes", "Notes")}
              </label>
              <textarea id="my-plan-notes" rows={3} maxLength={3000} value={notes} onChange={(e) => setNotes(e.target.value)} className={TEXTAREA} />
            </div>
            <label className="flex items-start gap-2.5 text-[13px] leading-snug">
              <input
                type="checkbox"
                checked={shared}
                onChange={(e) => setShared(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
              />
              <span>
                {t("edu.myPlan.share", "Let my teachers see it")}
                <span className={EDU_HINT}>{t("edu.myPlan.shareHint", "The teachers of courses you're on see your plan next to your progress.")}</span>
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
        ) : (
          <>
            {hasPlan ? (
              <dl className="mt-3 grid gap-3 text-[13.5px] sm:grid-cols-2">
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
                    <dt className={EDU_SECTION_LABEL}>{t("edu.plan.hours", "Hours a week")}</dt>
                    <dd className="mt-0.5 tabular-nums">{plan.hoursPerWeek}</dd>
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
                {t("edu.myPlan.none", "Write down what you want to learn, which subjects, and how many hours a week to aim for.")}
              </p>
            )}
            <label className="mt-3 flex items-start gap-2.5 border-t border-[color:var(--color-border-soft)] pt-3 text-[13px] leading-snug">
              <input
                type="checkbox"
                checked={plan.shared}
                disabled={busy}
                onChange={(e) => void toggleShared(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
              />
              <span>
                {t("edu.myPlan.share", "Let my teachers see it")}
                <span className={EDU_HINT}>
                  {plan.shared
                    ? t("edu.myPlan.sharedNote", "Your teachers can see this plan.")
                    : t("edu.myPlan.privateNote", "Only you see this plan.")}
                </span>
              </span>
            </label>
          </>
        )}
      </div>
    </section>
  );
}
