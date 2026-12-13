"use client";

/**
 * /education/learning: the courses a member and their children are
 * enrolled in, and the next classes across all of them, in the
 * member's own time.
 *
 * Each course says who in the family is in it ("You", "Mia", or
 * both). With more than one learner, a row of chips filters the page
 * to one of them; ?learner=self|<child id> opens it filtered.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageHeading } from "./page-heading";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import {
  CourseGrid,
  EDU_CARD,
  EDU_PRIMARY_LINK,
  EDU_SECONDARY_LINK,
  EduBack,
  EduEmpty,
  JoinClass,
  SessionRow,
  useViewerZone,
  zoneCity,
  type EduCourseCard,
  type EduSession,
} from "./edu-parts";

type Upcoming = EduSession & { course: { id: string; slug: string; title: string } };
/** "self" has name null. */
type LearnerRef = { key: string; name: string | null };
type LearningCourse = EduCourseCard & { learners: LearnerRef[] };

const SELF = "self";
const ALL = "";

function chipClass(on: boolean): string {
  return (
    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors " +
    (on
      ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

export function EduLearningClient({
  courses,
  upcoming,
  initialLearner = null,
}: {
  courses: LearningCourse[];
  upcoming: Upcoming[];
  initialLearner?: string | null;
}) {
  const t = useT();
  const zone = useViewerZone();
  const [toast, notify] = useToast();
  const nameOf = (l: LearnerRef) => (l.key === SELF || !l.name ? t("edu.family.you", "You") : l.name);

  // Everyone in the family who is in at least one course: you first, then the children.
  const learners = useMemo(() => {
    const seen = new Map<string, LearnerRef>();
    for (const c of courses) for (const l of c.learners) if (!seen.has(l.key)) seen.set(l.key, l);
    return [...seen.values()].sort((a, b) => (a.key === SELF ? -1 : b.key === SELF ? 1 : 0));
  }, [courses]);

  const [filter, setFilter] = useState<string>(
    initialLearner && learners.some((l) => l.key === initialLearner) ? initialLearner : ALL,
  );

  const shown = filter === ALL ? courses : courses.filter((c) => c.learners.some((l) => l.key === filter));
  const shownIds = new Set(shown.map((c) => c.id));
  const shownUpcoming = filter === ALL ? upcoming : upcoming.filter((s) => shownIds.has(s.course.id));
  const filterName = learners.find((l) => l.key === filter);
  const courseById = new Map(courses.map((c) => [c.id, c]));
  /** Who in the family can join a class: those enrolled in its course (you first), narrowed by the filter. */
  const joinersFor = (courseId: string) =>
    [...(courseById.get(courseId)?.learners ?? [])]
      .filter((l) => filter === ALL || l.key === filter)
      .sort((a, b) => (a.key === SELF ? -1 : b.key === SELF ? 1 : 0))
      .map((l) => ({ key: l.key, label: nameOf(l) }));

  const whoFor = (c: LearningCourse) =>
    c.learners.length === 0 ? null : (
      <p className="flex flex-wrap items-center gap-1 text-[12px] text-[color:var(--color-text-muted)]">
        <span>{t("edu.family.forLabel", "For:")}</span>
        {[...c.learners]
          .sort((a, b) => (a.key === SELF ? -1 : b.key === SELF ? 1 : 0))
          .map((l) => (
            <span
              key={l.key}
              className="inline-flex items-center rounded-full bg-[color:var(--color-brand-tint)] px-2 py-0.5 text-[11.5px] font-semibold text-[color:var(--color-brand-ink)]"
            >
              {nameOf(l)}
            </span>
          ))}
      </p>
    );

  return (
    <>
      <EduBack href="/education">{t("edu.backHome", "← Education")}</EduBack>
      <PageHeading
        title={t("edu.learning.title", "My learning")}
        intro={t("edu.family.learningIntro", "The courses you and your children are enrolled in, and the next classes.")}
        actions={
          <Link href="/education/family" className={EDU_SECONDARY_LINK}>
            {t("edu.family.homeLink", "My children")}
          </Link>
        }
      />

      {learners.length > 1 && (
        <div
          role="group"
          aria-label={t("edu.family.filterLabel", "Show courses for")}
          className="mb-5 flex gap-1.5 overflow-x-auto pb-1"
        >
          <button type="button" aria-pressed={filter === ALL} onClick={() => setFilter(ALL)} className={chipClass(filter === ALL)}>
            {t("edu.family.everyone", "Everyone")}
          </button>
          {learners.map((l) => (
            <button
              key={l.key}
              type="button"
              aria-pressed={filter === l.key}
              onClick={() => setFilter(l.key)}
              className={chipClass(filter === l.key)}
            >
              {nameOf(l)}
            </button>
          ))}
        </div>
      )}

      <section className="mb-8">
        <header className="mb-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("edu.learning.upcoming", "Upcoming classes")}</h2>
          <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.learning.zoneNote", "Times are in your time zone ({zone}).", { zone: zoneCity(zone) })}
          </p>
        </header>
        {shownUpcoming.length === 0 ? (
          <div className={`${EDU_CARD} p-6 text-center`}>
            <p className="text-[13.5px] text-[color:var(--color-text-muted)]">
              {t("edu.learning.noUpcoming", "No classes coming up.")}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {shownUpcoming.map((s) => (
              <SessionRow
                key={s.id}
                session={s}
                showClassroomNote
                footer={<JoinClass courseId={s.course.id} session={s} learners={joinersFor(s.course.id)} notify={notify} />}
                heading={
                  <Link
                    href={`/education/courses/${encodeURIComponent(s.course.slug)}`}
                    className="text-[12px] font-semibold text-[color:var(--color-brand)] hover:underline"
                  >
                    {s.course.title}
                  </Link>
                }
              />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-[17px] font-semibold tracking-[-0.01em]">{t("edu.learning.courses", "My courses")}</h2>
        {courses.length === 0 ? (
          <EduEmpty
            title={t("edu.learning.empty", "You haven't enrolled in a course yet")}
            blurb={t("edu.pay.learningEmptyBlurb", "Find something you'd like to learn. Many courses are free.")}
          >
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/education/courses" className={EDU_PRIMARY_LINK}>
                {t("edu.home.browseAll", "Browse all courses")}
              </Link>
              <Link href="/education/family" className={EDU_SECONDARY_LINK}>
                {t("edu.family.addChildLink", "Add a child")}
              </Link>
            </div>
          </EduEmpty>
        ) : shown.length === 0 ? (
          <EduEmpty
            title={t("edu.family.noneFor", "No courses for {name}", { name: filterName ? nameOf(filterName) : "" })}
          />
        ) : (
          <CourseGrid courses={shown} footerFor={whoFor} />
        )}
      </section>

      {toast}
    </>
  );
}
