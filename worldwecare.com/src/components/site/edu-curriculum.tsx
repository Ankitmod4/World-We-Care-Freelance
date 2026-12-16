"use client";

/**
 * "Curriculum" on the course page (lib/course-curriculum): modules, each
 * with its lessons and classes in order, then the lessons in no module.
 * Anyone who can see the course sees the outline; the teacher and enrolled
 * learners open lessons; learners see ticks for the lessons they've done
 * and the classes they joined, and their progress. A parent with several
 * enrolled children picks whose ticks to show.
 *
 * Shapes come from src/lib/course-curriculum.ts as TYPES only. LITERAL
 * t() calls throughout, so the string extractor can see every key.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CourseCurriculum, CurriculumClass, CurriculumLesson } from "@/lib/course-curriculum";
import { useT } from "./locale-context";
import { EDU_CARD, EDU_FIELD, LocalTime } from "./edu-parts";

export type EduCurriculum = CourseCurriculum;

export function lessonHref(slug: string, lessonId: string, learnerKey?: string | null): string {
  const q = learnerKey ? `?learner=${encodeURIComponent(learnerKey)}` : "";
  return `/education/courses/${encodeURIComponent(slug)}/lessons/${encodeURIComponent(lessonId)}${q}`;
}

export function Tick({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border " +
        (on ? "border-[color:var(--color-success)] bg-[color:var(--color-success)] text-white" : "border-[color:var(--color-border)]")
      }
    >
      {on && (
        <svg width="11" height="11" viewBox="0 0 20 20" fill="none" aria-hidden>
          <path d="M5 10.5l3.2 3L15 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-[color:var(--color-surface-muted)]" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-[color:var(--color-success)] transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function CurriculumSkeleton() {
  return (
    <section className={`${EDU_CARD} mt-4 p-5`} aria-hidden>
      <div className="h-4 w-32 animate-pulse rounded bg-[color:var(--color-surface-muted)]" />
      <div className="mt-4 space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded-[10px] bg-[color:var(--color-surface-muted)]" />
        ))}
      </div>
    </section>
  );
}

/** Mounted on the course page. Fetches its own data; shows nothing for a course without a curriculum. */
export function EduCurriculum({ courseId, slug }: { courseId: string; slug: string }) {
  const t = useT();
  const [data, setData] = useState<CourseCurriculum | null>(null);
  const [failed, setFailed] = useState(false);
  const [learner, setLearner] = useState<string | null>(null);

  const load = useCallback(
    async (key: string | null) => {
      const q = key ? `?learner=${encodeURIComponent(key)}` : "";
      const res = await fetch(`/api/user/education/courses/${encodeURIComponent(courseId)}/curriculum${q}`, { cache: "no-store" }).catch(() => null);
      const d = (await res?.json().catch(() => null)) as CourseCurriculum | null;
      if (res?.ok && d) setData(d);
      else setFailed(true);
    },
    [courseId],
  );

  useEffect(() => {
    void load(learner);
  }, [load, learner]);

  if (failed && !data) return null;
  if (!data) return <CurriculumSkeleton />;

  const lessonCount = data.modules.reduce((n, m) => n + m.lessons.length, 0) + data.loose.lessons.length;
  const hasModules = data.modules.length > 0;
  // A dated course without modules or lessons keeps its page as it was: the classes are listed below.
  if (!hasModules && lessonCount === 0) {
    if (!data.canManage || data.course.pacing !== "SELF_PACED") return null;
  }
  const minutes = [...data.modules.flatMap((m) => m.lessons), ...data.loose.lessons].reduce((n, l) => n + (l.durationMin ?? 0), 0);

  return (
    <section className={`${EDU_CARD} mt-4 p-5`} aria-labelledby="edu-curriculum-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="edu-curriculum-title" className="text-[16px] font-semibold tracking-[-0.01em]">
          {t("edu.curriculum.title", "Curriculum")}
        </h2>
        <span className="text-[12.5px] tabular-nums text-[color:var(--color-text-muted)]">
          {data.course.pacing === "SELF_PACED" && <span className="mr-1.5 font-medium text-[color:var(--color-brand-ink)]">{t("edu.pacing.selfPaced", "At your own pace")} ·</span>}
          {lessonCount === 1 ? t("edu.curriculum.oneLesson", "1 lesson") : t("edu.curriculum.nLessons", "{n} lessons", { n: lessonCount })}
          {minutes > 0 && ` · ${t("edu.curriculum.minutesTotal", "{n} min", { n: minutes })}`}
        </span>
      </div>

      {data.learners.length > 1 && (
        <label className="mt-3 block max-w-xs">
          <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">{t("edu.curriculum.whose", "Showing progress for")}</span>
          <select value={data.learnerKey ?? ""} onChange={(e) => setLearner(e.target.value)} className={EDU_FIELD}>
            {data.learners.map((l) => (
              <option key={l.key} value={l.key}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {data.progress && data.progress.total > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[13px] font-medium">
            {t("edu.curriculum.progress", "{done} of {total} lessons done", { done: data.progress.done, total: data.progress.total })}
            <span className="ml-1.5 tabular-nums text-[color:var(--color-text-muted)]">{data.progress.percent}%</span>
          </p>
          <ProgressBar percent={data.progress.percent} label={t("edu.curriculum.progressLabel", "Lessons done")} />
        </div>
      )}

      {lessonCount === 0 && !hasModules && (
        <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">
          {t("edu.curriculum.emptyTeacher", "No lessons yet. Add them from Manage this course.")}
        </p>
      )}

      {data.role === "visitor" && lessonCount > 0 && (
        <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)]">{t("edu.curriculum.enrolToOpen", "Enrol to open the lessons.")}</p>
      )}

      <div className="mt-4 space-y-4">
        {data.modules.map((m, i) => (
          <div key={m.id}>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
              {t("edu.curriculum.moduleN", "Module {n}", { n: i + 1 })}
            </p>
            <h3 className="text-[15px] font-semibold leading-snug">{m.title}</h3>
            {m.summary && <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">{m.summary}</p>}
            <Items lessons={m.lessons} classes={m.classes} data={data} />
            {m.lessons.length === 0 && m.classes.length === 0 && (
              <p className="mt-2 text-[12.5px] text-[color:var(--color-text-subtle)]">{t("edu.curriculum.moduleEmpty", "Nothing in this module yet.")}</p>
            )}
          </div>
        ))}
        {data.loose.lessons.length > 0 && (
          <div>
            {hasModules && <h3 className="text-[15px] font-semibold leading-snug">{t("edu.curriculum.otherLessons", "Other lessons")}</h3>}
            <Items lessons={data.loose.lessons} classes={[]} data={data} />
          </div>
        )}
      </div>
    </section>
  );
}

function Items({ lessons, classes, data }: { lessons: CurriculumLesson[]; classes: CurriculumClass[]; data: CourseCurriculum }) {
  const t = useT();
  if (!lessons.length && !classes.length) return null;
  return (
    <ul className="mt-2 space-y-1.5">
      {lessons.map((l) => {
        const inner = (
          <>
            {l.done !== null ? (
              <Tick on={l.done} label={l.done ? t("edu.curriculum.doneA11y", "Done") : t("edu.curriculum.notDoneA11y", "Not done yet")} />
            ) : (
              <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center text-[color:var(--color-text-subtle)]">
                <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
                  <path d="M4 4.5h12M4 10h12M4 15.5h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </span>
            )}
            <span className="min-w-0 flex-1 break-words text-[14px] leading-snug">{l.title}</span>
            {l.material?.kind === "VIDEO" && (
              <span className="shrink-0 rounded-full bg-[color:var(--color-brand-tint)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-brand-ink)]">
                {t("edu.curriculum.video", "Video")}
              </span>
            )}
            {l.durationMin ? <span className="shrink-0 text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">{t("edu.curriculum.minutes", "{n} min", { n: l.durationMin })}</span> : null}
          </>
        );
        return (
          <li key={l.id}>
            {data.canOpen ? (
              <Link
                href={lessonHref(data.course.slug, l.id, data.learnerKey)}
                className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] border border-[color:var(--color-border-soft)] px-3 py-2 transition-colors hover:border-[color:var(--color-brand)]"
              >
                {inner}
              </Link>
            ) : (
              <div className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] border border-[color:var(--color-border-soft)] px-3 py-2">{inner}</div>
            )}
          </li>
        );
      })}
      {classes.map((c) => (
        <li key={c.id} className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] bg-[color:var(--color-surface-muted)] px-3 py-2">
          {c.attended !== null && c.status !== "SCHEDULED" ? (
            <Tick on={c.attended} label={c.attended ? t("edu.curriculum.attendedA11y", "You joined") : t("edu.curriculum.missedA11y", "Not joined")} />
          ) : (
            <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center text-[color:var(--color-text-subtle)]">
              <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
                <rect x="3" y="4.5" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
                <path d="M3 8.5h14M7 3v3M13 3v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className={`block break-words text-[14px] leading-snug ${c.status === "CANCELLED" ? "line-through opacity-60" : ""}`}>{c.title}</span>
            <span className="block text-[12px] text-[color:var(--color-text-muted)]">
              {t("edu.curriculum.liveClass", "Live class")} · <LocalTime iso={c.startsAt} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
