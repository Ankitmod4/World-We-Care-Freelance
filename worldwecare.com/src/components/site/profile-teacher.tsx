"use client";

/**
 * The Teacher section of a member's ordinary profile.
 *
 * A teacher is a member like anyone else (same profile, posts, rooms,
 * Inspired and Inspirers); teaching is an add-on. So the profile shows
 * it as one section: headline, subjects, courses, students and rating,
 * with the way to their teacher page, and on your own profile, to your
 * teaching. Nothing shows for someone who isn't a verified teacher.
 *
 * The public profile passes the teacher in from the server; your own
 * profile page asks for it (GET /api/user/education/teachers/<id>,
 * which answers 404 for anyone who isn't a verified teacher).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "./locale-context";

export interface ProfileTeacher {
  userId: string;
  headline: string;
  subjects: string | null;
  publishedCourses: number;
  studentCount: number;
  rating: { average: number | null; count: number };
}

const LINK =
  "inline-flex h-9 items-center rounded-full border border-[color:var(--color-border)] px-4 text-[13px] font-semibold transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]";

export function ProfileTeacherSection({
  userId,
  teacher: initial,
  self = false,
}: {
  userId: string;
  /** From the server; leave out to fetch it here. Null: not a teacher. */
  teacher?: ProfileTeacher | null;
  self?: boolean;
}) {
  const t = useT();
  const [teacher, setTeacher] = useState<ProfileTeacher | null>(initial ?? null);

  useEffect(() => {
    if (initial !== undefined) return;
    let gone = false;
    void fetch(`/api/user/education/teachers/${encodeURIComponent(userId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { teacher?: ProfileTeacher } | null) => {
        if (!gone && d?.teacher) setTeacher(d.teacher);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [initial, userId]);

  if (!teacher) return null;

  const facts = [
    teacher.publishedCourses === 1
      ? t("profile.teacher.oneCourse", "1 course")
      : t("profile.teacher.courses", "{n} courses", { n: teacher.publishedCourses }),
    teacher.studentCount === 1
      ? t("profile.teacher.oneStudent", "1 student")
      : t("profile.teacher.students", "{n} students", { n: teacher.studentCount }),
    teacher.rating.average != null
      ? t("profile.teacher.rating", "{rating} from {count}", {
          rating: teacher.rating.average.toFixed(1),
          count:
            teacher.rating.count === 1
              ? t("profile.teacher.oneReview", "1 review")
              : t("profile.teacher.reviews", "{n} reviews", { n: teacher.rating.count }),
        })
      : null,
  ].filter(Boolean);

  return (
    <section className="mt-5">
      <h2 className="mb-3 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">
        {t("profile.teacher.heading", "Teacher")}
      </h2>
      <div className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-4 shadow-card sm:p-5">
        <div className="flex items-start gap-3">
          <svg width="22" height="22" viewBox="0 0 256 256" fill="currentColor" aria-hidden className="mt-0.5 shrink-0 text-[color:var(--color-brand)]">
            <path d="M251.76,88.94l-120-64a8,8,0,0,0-7.52,0l-120,64a8,8,0,0,0,0,14.12L32,117.87v48.42a15.91,15.91,0,0,0,4.06,10.65C49.16,191.53,78.51,216,128,216a130,130,0,0,0,48-8.76V240a8,8,0,0,0,16,0V199.51a115.63,115.63,0,0,0,27.94-22.57A15.91,15.91,0,0,0,224,166.29V117.87l27.76-14.81a8,8,0,0,0,0-14.12ZM128,200c-43.27,0-68.72-21.14-80-33.71V126.4l76.24,40.66a8,8,0,0,0,7.52,0L176,143.47v46.34C163.4,195.69,147.52,200,128,200Zm80-33.75a97.83,97.83,0,0,1-16,14.25V134.93l16-8.53ZM188,118.94l-.22-.13-56-29.87a8,8,0,0,0-7.52,14.12L171,128l-43,22.93L25,96,128,41.07,231,96Z" />
          </svg>
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <p className="text-[15.5px] font-semibold leading-snug">{teacher.headline}</p>
            {teacher.subjects && (
              <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">{teacher.subjects}</p>
            )}
            <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">{facts.join(" · ")}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/education/teachers/${encodeURIComponent(teacher.userId)}`} className={LINK}>
            {self
              ? t("profile.teacher.myPage", "My teacher page")
              : t("profile.teacher.page", "Teacher page and courses")}
          </Link>
          {self && (
            <Link href="/education/teach" className={LINK}>
              {t("profile.teacher.teaching", "My teaching")}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
