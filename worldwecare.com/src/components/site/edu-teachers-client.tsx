"use client";

/**
 * /education/teachers (the directory) and /education/teachers/[userId]
 * (one teacher's profile and courses).
 *
 * The directory filters by subject, country, teaching language and
 * "verified to teach children" (part 7), and each card shows the
 * teacher's rating and years of experience.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import { SearchIcon } from "./edu-catalogue-client";
import { RatingLine } from "./edu-extra-parts";
import { TranslatedContent } from "./translated-content";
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

type Country = { code: string; name: string; emojiFlag: string | null; teachers: number };
export interface TeacherFilters {
  subject: string;
  country: string;
  language: string;
  children: boolean;
}

const FILTER_FIELD =
  "h-10 w-full rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[13.5px] placeholder:text-[color:var(--color-text-subtle)] focus:border-[color:var(--color-brand)] focus:outline-none";

export function EduTeachersClient({ initialQ, initialFilters }: { initialQ: string; initialFilters?: Partial<TeacherFilters> }) {
  const t = useT();
  const [search, setSearch] = useState(initialQ);
  const [q, setQ] = useState(initialQ);
  const [subjectInput, setSubjectInput] = useState(initialFilters?.subject ?? "");
  const [languageInput, setLanguageInput] = useState(initialFilters?.language ?? "");
  const [subject, setSubject] = useState(initialFilters?.subject ?? "");
  const [language, setLanguage] = useState(initialFilters?.language ?? "");
  const [country, setCountry] = useState(initialFilters?.country ?? "");
  const [children, setChildren] = useState(!!initialFilters?.children);
  const [countries, setCountries] = useState<Country[]>([]);
  const filtered = !!(subject || language || country || children);
  const [items, setItems] = useState<EduTeacher[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const id = setTimeout(() => {
      setQ(search.trim());
      setSubject(subjectInput.trim());
      setLanguage(languageInput.trim());
    }, 300);
    return () => clearTimeout(id);
  }, [search, subjectInput, languageInput]);

  const params = useCallback(
    (next?: string | null) => {
      const p = new URLSearchParams();
      if (q) p.set("q", q);
      if (subject) p.set("subject", subject);
      if (country) p.set("country", country);
      if (language) p.set("language", language);
      if (children) p.set("children", "1");
      if (next) p.set("cursor", next);
      return p.toString();
    },
    [q, subject, country, language, children],
  );

  useEffect(() => {
    const qs = params();
    window.history.replaceState(window.history.state, "", `/education/teachers${qs ? `?${qs}` : ""}`);
  }, [params]);

  const url = useCallback((next?: string | null) => `/api/user/education/teachers?${params(next)}`, [params]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setMoreError(false);
    try {
      const res = await fetch(url(), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: EduTeacher[]; nextCursor?: string | null; countries?: Country[] };
      if (id !== requestId.current) return;
      setItems(d.items ?? []);
      setCursor(d.nextCursor ?? null);
      if (d.countries) setCountries(d.countries);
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

      <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="block">
          <span className="sr-only">{t("edu.teachers.subject", "Subject")}</span>
          <input
            value={subjectInput}
            maxLength={60}
            onChange={(e) => setSubjectInput(e.target.value)}
            placeholder={t("edu.teachers.subjectPlaceholder", "Subject, e.g. Maths")}
            className={FILTER_FIELD}
          />
        </label>
        <label className="block">
          <span className="sr-only">{t("edu.teachers.country", "Country")}</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)} className={`${FILTER_FIELD} pr-8`}>
            <option value="">{t("edu.teachers.anyCountry", "Any country")}</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.teachers})
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">{t("edu.teachers.language", "Teaching language")}</span>
          <input
            value={languageInput}
            maxLength={40}
            onChange={(e) => setLanguageInput(e.target.value)}
            placeholder={t("edu.teachers.languagePlaceholder", "Language, e.g. Spanish")}
            className={FILTER_FIELD}
          />
        </label>
        <label className="flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[13px]">
          <input
            type="checkbox"
            checked={children}
            onChange={(e) => setChildren(e.target.checked)}
            className="h-4 w-4 accent-[color:var(--color-brand)]"
          />
          {t("edu.teachers.childrenOnly", "Teaches children")}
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
        ) : q || filtered ? (
          <EduEmpty title={t("edu.teachers.emptySearch", "No teachers match that search.")}>
            {filtered && (
              <button
                type="button"
                onClick={() => {
                  setSubjectInput("");
                  setLanguageInput("");
                  setCountry("");
                  setChildren(false);
                }}
                className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
              >
                {t("edu.teachers.clearFilters", "Clear filters")}
              </button>
            )}
          </EduEmpty>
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
                  {x.rating.count > 0 && (
                    <div className="mt-1">
                      <RatingLine rating={x.rating} compact size={12} />
                    </div>
                  )}
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">
                    <span>
                      {x.publishedCourses === 1
                        ? t("edu.home.oneCourse", "1 course")
                        : t("edu.home.nCourses", "{n} courses", { n: x.publishedCourses })}
                    </span>
                    {x.experienceYears !== null && x.experienceYears > 0 && (
                      <>
                        <span aria-hidden>·</span>
                        <span>
                          {x.experienceYears === 1
                            ? t("edu.teacher.oneYear", "1 year teaching")
                            : t("edu.teacher.nYears", "{n} years teaching", { n: x.experienceYears })}
                        </span>
                      </>
                    )}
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
          <div className="min-w-0 flex-1 basis-[200px]">
            <h1 className="text-[22px] font-semibold leading-snug tracking-[-0.02em]">{x.name}</h1>
            {x.headline && <p className="mt-0.5 text-[14.5px] text-[color:var(--color-text-muted)]"><TranslatedContent kind="teacher" id={x.userId} field="headline" text={x.headline} toggle={false} /></p>}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex shrink-0 items-center rounded-full bg-[color:var(--color-brand-tint)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-brand-ink)]">
                {t("edu.teacher.verified", "Verified teacher")}
              </span>
              {x.worksWithChildren && <ChildrenBadge />}
            </div>
            <div className="mt-2">
              <RatingLine rating={x.rating} />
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

        {x.bio && <p className="mt-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed"><TranslatedContent kind="teacher" id={x.userId} field="bio" text={x.bio} /></p>}

        {x.qualifications && (
          <div className="mt-4">
            <h2 className={EDU_SECTION_LABEL}>{t("edu.teacher.qualifications", "Qualifications")}</h2>
            <ul className="mt-1.5 space-y-1">
              {x.qualifications
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean)
                .map((l, i) => (
                  <li key={i} className="flex items-start gap-2 text-[14px] leading-snug">
                    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden className="mt-0.5 shrink-0 text-[color:var(--color-brand)]">
                      <path d="M10 3l7.5 3.5L10 10 2.5 6.5 10 3z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      <path d="M5.5 8.2v4c0 1.3 2 2.3 4.5 2.3s4.5-1 4.5-2.3v-4" stroke="currentColor" strokeWidth="1.4" />
                    </svg>
                    <span className="min-w-0 break-words">{l}</span>
                  </li>
                ))}
            </ul>
          </div>
        )}

        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[color:var(--color-border-soft)] pt-3 text-[13px] sm:grid-cols-2">
          {x.subjects && (
            <div>
              <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.subjects", "Subjects")}</dt>
              <dd className="mt-1">{x.subjects}</dd>
            </div>
          )}
          {x.experienceYears !== null && (
            <div>
              <dt className={EDU_SECTION_LABEL}>{t("edu.teacher.experience", "Teaching experience")}</dt>
              <dd className="mt-1 tabular-nums">
                {x.experienceYears === 0
                  ? t("edu.teacher.newTeacher", "Less than a year")
                  : x.experienceYears === 1
                    ? t("edu.teacher.oneYearShort", "1 year")
                    : t("edu.teacher.nYearsShort", "{n} years", { n: x.experienceYears })}
              </dd>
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
