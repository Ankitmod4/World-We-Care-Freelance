"use client";

/**
 * /education/learning: the courses a member is enrolled in, and their
 * next classes across all of them, in the member's own time.
 */

import Link from "next/link";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import {
  CourseGrid,
  EDU_CARD,
  EDU_PRIMARY_LINK,
  EduBack,
  EduEmpty,
  SessionRow,
  useViewerZone,
  zoneCity,
  type EduCourseCard,
  type EduSession,
} from "./edu-parts";

type Upcoming = EduSession & { course: { id: string; slug: string; title: string } };

export function EduLearningClient({ courses, upcoming }: { courses: EduCourseCard[]; upcoming: Upcoming[] }) {
  const t = useT();
  const zone = useViewerZone();

  return (
    <>
      <EduBack href="/education">{t("edu.backHome", "← Education")}</EduBack>
      <PageHeading
        title={t("edu.learning.title", "My learning")}
        intro={t("edu.learning.intro", "The courses you're enrolled in and your next classes.")}
      />

      <section className="mb-8">
        <header className="mb-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("edu.learning.upcoming", "Upcoming classes")}</h2>
          <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.learning.zoneNote", "Times are in your time zone ({zone}).", { zone: zoneCity(zone) })}
          </p>
        </header>
        {upcoming.length === 0 ? (
          <div className={`${EDU_CARD} p-6 text-center`}>
            <p className="text-[13.5px] text-[color:var(--color-text-muted)]">
              {t("edu.learning.noUpcoming", "No classes coming up.")}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((s) => (
              <SessionRow
                key={s.id}
                session={s}
                showClassroomNote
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
            blurb={t("edu.learning.emptyBlurb", "Find something you'd like to learn. Every course is free.")}
          >
            <Link href="/education/courses" className={EDU_PRIMARY_LINK}>
              {t("edu.home.browseAll", "Browse all courses")}
            </Link>
          </EduEmpty>
        ) : (
          <CourseGrid courses={courses} />
        )}
      </section>
    </>
  );
}
