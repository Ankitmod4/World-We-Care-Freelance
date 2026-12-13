"use client";

/**
 * /education/teachers (the directory) and /education/teachers/[userId]
 * (one teacher's profile and courses).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import { SearchIcon } from "./edu-catalogue-client";
import {
  ChildrenBadge,
  CourseGrid,
  EDU_CARD,
  EDU_LINK_BTN,
  EDU_SECTION_LABEL,
  EduAvatar,
  EduBack,
  EduEmpty,
  hostOf,
  zoneCity,
  type EduCourseCard,
  type EduTeacher,
} from "./edu-parts";

/* ── the directory ──────────────────────────────────────────── */

export function EduTeachersClient({ initialQ }: { initialQ: string }) {
  const t = useT();
  const [search, setSearch] = useState(initialQ);
  const [q, setQ] = useState(initialQ);
  const [items, setItems] = useState<EduTeacher[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const id = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    window.history.replaceState(
      window.history.state,
      "",
      `/education/teachers${q ? `?q=${encodeURIComponent(q)}` : ""}`,
    );
  }, [q]);

  const url = useCallback(
    (next?: string | null) => {
      const p = new URLSearchParams();
      if (q) p.set("q", q);
      if (next) p.set("cursor", next);
      return `/api/user/education/teachers?${p.toString()}`;
    },
    [q],
  );

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setMoreError(false);
    try {
      const res = await fetch(url(), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: EduTeacher[]; nextCursor?: string | null };
      if (id !== requestId.current) return;
      setItems(d.items ?? []);
      setCursor(d.nextCursor ?? null);
    } catch {
      if (id === requestId.current) {
        setItems([]);
        setCursor(null);
        setLoadError(true);
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await fetch(url(cursor), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: EduTeacher[]; nextCursor?: string | null };
      if (id !== requestId.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.userId));
        return [...prev, ...(d.items ?? []).filter((i) => !seen.has(i.userId))];
      });
      setCursor(d.nextCursor ?? null);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <>
      <EduBack href="/education">{t("edu.backHome", "← Education")}</EduBack>
      <PageHeading
        title={t("edu.teachers.title", "Teachers")}
        intro={t("edu.teachers.intro", "Every teacher here has been verified by the World We Care team.")}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">{t("edu.teachers.searchLabel", "Search teachers")}</span>
          <SearchIcon />
          <input
            type="search"
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("edu.teachers.searchPlaceholder", "Search by name, headline or subject")}
            className="h-10 w-full rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] pl-9 pr-3.5 text-[13.5px] placeholder:text-[color:var(--color-text-subtle)] focus:border-[color:var(--color-brand)] focus:outline-none"
          />
        </label>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`${EDU_CARD} flex animate-pulse gap-3 p-4`}>
              <div className="h-10 w-10 rounded-full bg-[color:var(--color-surface-muted)]" />
              <div className="flex-1">
                <div className="mb-2 h-4 w-1/2 rounded bg-[color:var(--color-surface-muted)]" />
                <div className="h-3.5 w-full rounded bg-[color:var(--color-surface-muted)]" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        loadError ? (
          <EduEmpty title={t("edu.teachers.loadFailed", "Couldn't load the teachers.")}>
            <button
              type="button"
              onClick={() => void load()}
              className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
            >
              {t("edu.retry", "Try again")}
            </button>
          </EduEmpty>
        ) : q ? (
          <EduEmpty title={t("edu.teachers.emptySearch", "No teachers match that search.")} />
        ) : (
          <EduEmpty
            title={t("edu.teachers.empty", "No verified teachers yet")}
            blurb={t("edu.teachers.emptyBlurb", "Teachers appear here once their verification is approved.")}
          />
        )
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((x) => (
            <li key={x.userId}>
              <Link
                href={`/education/teachers/${x.userId}`}
                className={`${EDU_CARD} group flex h-full items-start gap-3 p-4 transition-all hover:border-[color:var(--color-border-strong)]`}
              >
                <EduAvatar name={x.name} url={x.avatarUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold tracking-[-0.01em] group-hover:text-[color:var(--color-brand)]">
                    {x.name}
                  </p>
                  {x.headline && (
                    <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-[color:var(--color-text-muted)]">
                      {x.headline}
                    </p>
                  )}
                  {x.subjects && (
                    <p className="mt-1 line-clamp-1 text-[12px] text-[color:var(--color-text-subtle)]">{x.subjects}</p>
                  )}
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">
                    <span>
                      {x.publishedCourses === 1
                        ? t("edu.home.oneCourse", "1 course")
                        : t("edu.home.nCourses", "{n} courses", { n: x.publishedCourses })}
                    </span>
                    {x.country && (
                      <>
                        <span aria-hidden>·</span>
                        <span>
                          {x.country.emojiFlag && <span aria-hidden>{x.country.emojiFlag} </span>}
                          {x.country.name}
                        </span>
                      </>
                    )}
                  </p>
                  {x.worksWithChildren && (
                    <div className="mt-2">
                      <ChildrenBadge />
                    </div>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!loading && items.length > 0 && cursor && (
        <div className="flex flex-col items-center gap-1.5 pt-4">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 text-[13.5px] font-medium transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)] disabled:opacity-50"
          >
            {loadingMore ? t("edu.loading", "Loading…") : t("edu.loadMore", "Load more")}
          </button>
          {moreError && (
            <p role="alert" className="text-[12.5px] text-[color:var(--color-danger)]">
              {t("edu.loadMoreFailed", "Couldn't load more. Try again.")}
            </p>
          )}
        </div>
      )}
    </>
  );
}

/* ── one teacher ────────────────────────────────────────────── */

export function EduTeacherProfileClient({
  teacher: x,
  courses,
  isMe,
}: {
  teacher: EduTeacher;
  courses: EduCourseCard[];
  isMe: boolean;
}) {
  const t = useT();
  return (
    <>
      <EduBack href="/education/teachers">{t("edu.teacher.back", "← All teachers")}</EduBack>

      <article className={`${EDU_CARD} p-5`}>
        <div className="flex flex-wrap items-start gap-4">
          <EduAvatar name={x.name} url={x.avatarUrl} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold leading-snug tracking-[-0.02em]">{x.name}</h1>
            {x.headline && <p className="mt-0.5 text-[14.5px] text-[color:var(--color-text-muted)]">{x.headline}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex shrink-0 items-center rounded-full bg-[color:var(--color-brand-tint)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-brand-ink)]">
                {t("edu.teacher.verified", "Verified teacher")}
              </span>
              {x.worksWithChildren && <ChildrenBadge />}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href={`/u/${x.userId}`} className={EDU_LINK_BTN}>
              {t("edu.teacher.memberProfile", "Member profile")}
            </Link>
            {isMe && (
              <Link href="/education/teach/profile" className={EDU_LINK_BTN}>
                {t("edu.teacher.editMine", "Edit my teacher profile")}
              </Link>
            )}
          </div>
        </div>

        {x.bio && <p className="mt-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{x.bio}</p>}

        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[color:var(--color-border-soft)] pt-3 text-[13px] sm:grid-cols-2">
          {x.subjects && (
            <div>
              <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.subjects", "Subjects")}</dt>
              <dd className="mt-1">{x.subjects}</dd>
            </div>
          )}
          {x.languages && (
            <div>
              <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.languages", "Languages")}</dt>
              <dd className="mt-1">{x.languages}</dd>
            </div>
          )}
          {x.timezone && (
            <div>
              <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.timezone", "Time zone")}</dt>
              <dd className="mt-1">
                {zoneCity(x.timezone)} <span className="text-[color:var(--color-text-subtle)]">({x.timezone})</span>
              </dd>
            </div>
          )}
          {x.country && (
            <div>
              <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.country", "Country")}</dt>
              <dd className="mt-1">
                {x.country.emojiFlag && <span aria-hidden>{x.country.emojiFlag} </span>}
                {x.country.name}
              </dd>
            </div>
          )}
          {x.website && (
            <div>
              <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.website", "Website")}</dt>
              <dd className="mt-1">
                <a
                  href={x.website}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="font-medium text-[color:var(--color-brand)] hover:underline"
                >
                  {hostOf(x.website)}
                </a>
              </dd>
            </div>
          )}
          <div>
            <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.students", "Students")}</dt>
            <dd className="mt-1 tabular-nums">{x.studentCount.toLocaleString()}</dd>
          </div>
        </dl>
      </article>

      <section className="mt-6">
        <h2 className="mb-3 text-[17px] font-semibold tracking-[-0.01em]">
          {t("edu.teacher.coursesTitle", "Courses by {name}", { name: x.name })}
        </h2>
        {courses.length === 0 ? (
          <EduEmpty title={t("edu.teacher.noCourses", "No published courses yet.")} />
        ) : (
          <CourseGrid courses={courses} />
        )}
      </section>
    </>
  );
}
