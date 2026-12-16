"use client";

/**
 * /education/courses/[slug]/lessons/[lessonId]: one lesson
 * (lib/course-curriculum). Its module, title and length; the lesson
 * video (plays in place) or other material; the teacher's text; and for
 * enrolled learners "Mark as done", with whose lesson it is when a parent
 * has several children on the course. Previous / next follow the
 * curriculum order. The server checks every call again.
 *
 * LITERAL t() calls throughout, so the string extractor can see every key.
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LessonDetail } from "@/lib/course-curriculum";
import { serverText } from "@/lib/i18n-core";
import { Button } from "@/components/ui/button";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import { EDU_CARD, EDU_FIELD, EDU_LINK_BTN, EDU_PRIMARY_LINK, EduBack, EduEmpty, hostOf } from "./edu-parts";
import { MaterialIcon, materialType, materialTypeLabel, openMaterialFile } from "./edu-material-parts";
import { LessonVideoBlock } from "./edu-lesson-video";
import { ProgressBar, lessonHref } from "./edu-curriculum";

export function EduLessonDenied({ slug }: { slug: string }) {
  const t = useT();
  const courseHref = `/education/courses/${encodeURIComponent(slug)}`;
  return (
    <>
      <EduBack href={courseHref}>{t("edu.materials.back", "← Back to the course")}</EduBack>
      <EduEmpty
        title={t("edu.lesson.pageTitle", "Lesson")}
        blurb={t("edu.lesson.denied", "Lessons are for the course's teacher and enrolled students. Enrol to open them.")}
      >
        <Link href={courseHref} className={EDU_PRIMARY_LINK}>
          {t("edu.materials.toCourse", "Go to the course")}
        </Link>
      </EduEmpty>
    </>
  );
}

export function EduLessonClient({ initial }: { initial: LessonDetail }) {
  const t = useT();
  const router = useRouter();
  const [toast, notify] = useToast();
  const [done, setDone] = useState(initial.done);
  const [progress, setProgress] = useState(initial.progress);
  const [busy, setBusy] = useState<string | null>(null);
  const { course, lesson } = initial;
  const courseHref = `/education/courses/${encodeURIComponent(course.slug)}`;
  const api = `/api/user/education/courses/${encodeURIComponent(course.id)}`;
  const m = lesson.material;

  const mark = async (next: boolean) => {
    if (busy) return;
    setBusy("done");
    try {
      const res = await fetch(`${api}/curriculum/lessons/${encodeURIComponent(lesson.id)}/done`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ learner: initial.learnerKey, done: next }),
      });
      const d = (await res.json().catch(() => ({}))) as { done?: boolean; progress?: LessonDetail["progress"]; error?: string };
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      if (!res.ok || typeof d.done !== "boolean") {
        notify(serverText(t, d.error) || t("edu.actionFailed", "That didn't work. Try again."));
        return;
      }
      setDone(d.done);
      if (d.progress) setProgress(d.progress);
      if (d.done && initial.next) notify(t("edu.lesson.doneNext", "Done. On to the next lesson when you're ready."));
      else if (d.done && d.progress && d.progress.done >= d.progress.total) notify(t("edu.lesson.allDone", "That's every lesson done. Well done!"));
    } catch {
      notify(t("edu.network", "Network error. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const openFile = async () => {
    if (!m || busy) return;
    setBusy("open");
    const err = await openMaterialFile(`${api}/materials/${encodeURIComponent(m.id)}/link`, t);
    setBusy(null);
    if (err === "signin") window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    else if (err) notify(err);
  };

  const learnerName = initial.learners.find((l) => l.key === initial.learnerKey)?.name;

  return (
    <>
      <EduBack href={courseHref}>{t("edu.materials.back", "← Back to the course")}</EduBack>

      <article className={`${EDU_CARD} p-5`}>
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
          {lesson.module ? lesson.module.title : course.title}
        </p>
        <h1 className="mt-1 break-words text-[22px] font-semibold leading-tight tracking-[-0.02em]">{lesson.title}</h1>
        {lesson.durationMin ? (
          <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">{t("edu.lesson.minutes", "About {n} minutes", { n: lesson.durationMin })}</p>
        ) : null}

        {m && (
          <div className="mt-4">
            {m.kind === "VIDEO" && m.video ? (
              <LessonVideoBlock video={m.video} title={m.title} teacher={initial.canManage} />
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
                <MaterialIcon type={materialType(m)} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[14px] font-semibold leading-snug">{m.title}</p>
                  <p className="text-[12px] text-[color:var(--color-text-subtle)]">
                    {materialTypeLabel(t, materialType(m))}
                    {m.kind === "LINK" && m.url ? ` · ${hostOf(m.url)}` : ""}
                  </p>
                </div>
                {m.kind === "LINK" && m.url ? (
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className={EDU_LINK_BTN}>
                    {t("edu.materials.openLink", "Open link")} ↗
                  </a>
                ) : (
                  <Button size="sm" loading={busy === "open"} disabled={!!busy} onClick={() => void openFile()}>
                    {m.opensInline ? t("edu.materials.open", "Open") : t("edu.materials.download", "Download")}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {lesson.body ? (
          <div className="mt-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{lesson.body}</div>
        ) : !m ? (
          <p className="mt-4 text-[13px] text-[color:var(--color-text-muted)]">{t("edu.lesson.empty", "The teacher hasn't added anything to this lesson yet.")}</p>
        ) : null}
      </article>

      {done !== null && (
        <section className={`${EDU_CARD} mt-4 space-y-3 p-5`}>
          {initial.learners.length > 1 && (
            <label className="block max-w-xs">
              <span className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">{t("edu.lesson.whose", "Whose lesson is this?")}</span>
              <select
                value={initial.learnerKey ?? ""}
                onChange={(e) => router.replace(lessonHref(course.slug, lesson.id, e.target.value))}
                className={EDU_FIELD}
              >
                {initial.learners.map((l) => (
                  <option key={l.key} value={l.key}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant={done ? "secondary" : "primary"} loading={busy === "done"} disabled={!!busy} onClick={() => void mark(!done)}>
              {done ? t("edu.lesson.undo", "Mark as not done") : t("edu.lesson.markDone", "Mark as done")}
            </Button>
            {done && (
              <span className="text-[13px] font-medium text-[color:var(--color-success-ink)]">
                {initial.learners.length > 1 && learnerName
                  ? t("edu.lesson.doneFor", "Done for {name}", { name: learnerName })
                  : t("edu.lesson.doneLabel", "Done")}
              </span>
            )}
          </div>
          {progress && progress.total > 0 && (
            <div>
              <p className="mb-1.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("edu.curriculum.progress", "{done} of {total} lessons done", { done: progress.done, total: progress.total })}
              </p>
              <ProgressBar percent={progress.percent} label={t("edu.curriculum.progressLabel", "Lessons done")} />
            </div>
          )}
        </section>
      )}

      <nav className="mt-4 flex flex-wrap justify-between gap-2" aria-label={t("edu.lesson.navA11y", "Other lessons")}>
        {initial.prev ? (
          <Link href={lessonHref(course.slug, initial.prev.id, initial.learnerKey)} className={`${EDU_LINK_BTN} max-w-full truncate`}>
            ← {initial.prev.title}
          </Link>
        ) : (
          <span />
        )}
        {initial.next ? (
          <Link href={lessonHref(course.slug, initial.next.id, initial.learnerKey)} className={`${EDU_LINK_BTN} max-w-full truncate`}>
            {initial.next.title} →
          </Link>
        ) : (
          <Link href={courseHref} className={EDU_LINK_BTN}>
            {t("edu.lesson.backToCourse", "Back to the course")}
          </Link>
        )}
      </nav>

      {toast}
    </>
  );
}
