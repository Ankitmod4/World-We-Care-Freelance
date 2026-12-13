"use client";

/**
 * /education: subjects, courses starting soon, the newest courses, the
 * teachers directory, and — for a member — "My learning" and the way
 * into teaching.
 */

import Link from "next/link";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import {
  CourseGrid,
  EDU_CARD,
  EDU_PRIMARY_LINK,
  EDU_SECONDARY_LINK,
  TeachVerifyCard,
  type EduCategory,
  type EduCourseCard,
} from "./edu-parts";

export interface EduHomeData {
  categories: EduCategory[];
  newest: EduCourseCard[];
  startingSoon: EduCourseCard[];
  teacherCount: number;
  me: { signedIn: boolean; isTeacher: boolean; worksWithChildren: boolean; enrolledCount: number };
}

export function EduHomeClient({ data }: { data: EduHomeData }) {
  const t = useT();
  const { me } = data;

  return (
    <>
      <PageHeading
        title={t("edu.home.title", "Education")}
        intro={t(
          "edu.pay.homeIntro",
          "Courses and live classes from verified teachers, many of them free: languages, skills, school subjects and more.",
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            {me.signedIn && (
              <Link href="/education/learning" className={EDU_SECONDARY_LINK}>
                {t("edu.home.myLearning", "My learning")}
                <span className="ml-1.5 rounded-full bg-[color:var(--color-brand-tint)] px-1.5 text-[11.5px] tabular-nums text-[color:var(--color-brand-ink)]">
                  {me.enrolledCount}
                </span>
              </Link>
            )}
            {me.signedIn && (
              <Link href="/education/family" className={EDU_SECONDARY_LINK}>
                {t("edu.family.homeLink", "My children")}
              </Link>
            )}
            <Link
              href="/education/courses"
              className="inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
            >
              {t("edu.home.browseAll", "Browse all courses")}
            </Link>
          </div>
        }
      />

      {/* Subjects */}
      <section className="mb-8">
        <header className="mb-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("edu.home.subjects", "Subjects")}</h2>
        </header>
        {data.categories.length === 0 ? (
          <div className={`${EDU_CARD} p-6 text-center`}>
            <p className="text-[13.5px] text-[color:var(--color-text-muted)]">
              {t("edu.home.noSubjects", "No subjects yet.")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.categories.map((c) => (
              <Link
                key={c.id}
                href={`/education/courses?category=${encodeURIComponent(c.slug)}`}
                className={`${EDU_CARD} group flex min-w-0 items-start gap-3 p-4 transition-all hover:border-[color:var(--color-border-strong)]`}
              >
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[20px]"
                  style={{ backgroundColor: c.color ? `${c.color}1f` : "var(--color-surface-muted)" }}
                  aria-hidden
                >
                  {c.emoji ?? "•"}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14.5px] font-semibold tracking-[-0.01em] group-hover:text-[color:var(--color-brand)]">
                    {c.name}
                  </span>
                  {c.description && (
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-[color:var(--color-text-muted)] line-clamp-2">
                      {c.description}
                    </span>
                  )}
                  <span className="mt-1 block text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">
                    {c.courseCount === 1
                      ? t("edu.home.oneCourse", "1 course")
                      : t("edu.home.nCourses", "{n} courses", { n: c.courseCount })}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <CourseRow
        title={t("edu.home.startingSoon", "Starting soon")}
        blurb={t("edu.home.startingSoonBlurb", "Courses with a class coming up.")}
        seeAll="/education/courses?sort=soon"
        courses={data.startingSoon}
        empty={t("edu.home.noneSoon", "No classes are scheduled yet.")}
      />

      <CourseRow
        title={t("edu.home.newest", "New courses")}
        seeAll="/education/courses?sort=new"
        courses={data.newest}
        empty={t("edu.home.noneNew", "No courses have been published yet.")}
      />

      {/* Teachers */}
      <section className="mb-8">
        <Link
          href="/education/teachers"
          className={`${EDU_CARD} group flex flex-wrap items-center justify-between gap-3 p-5 transition-all hover:border-[color:var(--color-border-strong)]`}
        >
          <span className="min-w-0">
            <span className="block text-[16px] font-semibold tracking-[-0.01em] group-hover:text-[color:var(--color-brand)]">
              {t("edu.home.teachersTitle", "Meet the teachers")}
            </span>
            <span className="mt-0.5 block text-[13px] text-[color:var(--color-text-muted)]">
              {data.teacherCount === 1
                ? t("edu.home.oneTeacher", "1 verified teacher")
                : t("edu.home.nTeachers", "{n} verified teachers", { n: data.teacherCount.toLocaleString() })}
            </span>
          </span>
          <span className="text-[13px] font-medium text-[color:var(--color-brand)]">
            {t("edu.home.seeTeachers", "See all teachers →")}
          </span>
        </Link>
      </section>

      {/* Teaching */}
      {me.isTeacher ? (
        <div className={`${EDU_CARD} p-6 sm:p-8`}>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{t("edu.verify.title", "Teach on World We Care")}</h2>
          <p className="mt-1 max-w-[62ch] text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
            {t(
              "edu.home.teacherBlurb",
              "You're a verified teacher. Write a course, schedule its classes and send it for review.",
            )}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/education/teach" className={EDU_PRIMARY_LINK}>
              {t("edu.home.teachCta", "Go to my teaching")}
            </Link>
            <Link href="/education/teach/new" className={EDU_SECONDARY_LINK}>
              {t("edu.teach.newCourse", "New course")}
            </Link>
          </div>
        </div>
      ) : (
        <TeachVerifyCard signedIn={me.signedIn} />
      )}
    </>
  );
}

function CourseRow({
  title,
  blurb,
  seeAll,
  courses,
  empty,
}: {
  title: string;
  blurb?: string;
  seeAll: string;
  courses: EduCourseCard[];
  empty: string;
}) {
  const t = useT();
  return (
    <section className="mb-8">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
          {blurb && <p className="mt-0.5 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">{blurb}</p>}
        </div>
        <Link href={seeAll} className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline">
          {t("edu.home.seeAll", "See all")}
        </Link>
      </header>
      {courses.length === 0 ? (
        <div className={`${EDU_CARD} p-6 text-center`}>
          <p className="text-[13.5px] text-[color:var(--color-text-muted)]">{empty}</p>
        </div>
      ) : (
        <CourseGrid courses={courses} />
      )}
    </section>
  );
}
