"use client";

/**
 * /education/courses: the catalogue, with filters for subject, level,
 * audience, language, format (one-to-one or group), "Free only" and a
 * search, four sorts (newest, starting soon, popular, top rated) and
 * "Load more".
 *
 * Every filter lives in the address too, so a subject tile on the home
 * page, "See all", the back button and a shared link all land on the
 * same view. The list itself comes from GET /api/user/education/courses.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import {
  CourseGrid,
  CourseGridSkeleton,
  EDU_AUDIENCES,
  EDU_LEVELS,
  EduBack,
  EduEmpty,
  audienceLabel,
  levelLabel,
  type EduCategory,
  type EduCourseCard,
} from "./edu-parts";

export interface EduCatalogueFilters {
  category: string;
  level: string;
  audience: string;
  language: string;
  q: string;
  sort: "new" | "soon" | "popular" | "rating";
  format: "" | "one-to-one" | "group";
  free: boolean;
}

const PILL_GROUP =
  "inline-flex h-10 max-w-full items-center overflow-x-auto rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-1";
const SELECT =
  "h-10 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[12.5px] font-medium text-[color:var(--color-text-muted)] focus:border-[color:var(--color-brand)] focus:outline-none";
const TEXT_INPUT =
  "h-10 w-full rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] pl-9 pr-3.5 text-[13.5px] placeholder:text-[color:var(--color-text-subtle)] focus:border-[color:var(--color-brand)] focus:outline-none";

function pillClass(on: boolean): string {
  return (
    "h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[12.5px] font-medium transition-colors " +
    (on
      ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
      : "text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

export function EduCatalogueClient({ categories, initial }: { categories: EduCategory[]; initial: EduCatalogueFilters }) {
  const t = useT();
  const [category, setCategory] = useState(initial.category);
  const [level, setLevel] = useState(initial.level);
  const [audience, setAudience] = useState(initial.audience);
  const [languageInput, setLanguageInput] = useState(initial.language);
  const [language, setLanguage] = useState(initial.language);
  const [search, setSearch] = useState(initial.q);
  const [q, setQ] = useState(initial.q);
  const [sort, setSort] = useState<EduCatalogueFilters["sort"]>(initial.sort);
  const [format, setFormat] = useState<EduCatalogueFilters["format"]>(initial.format);
  const [free, setFree] = useState(initial.free);
  const [items, setItems] = useState<EduCourseCard[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [unknownCategory, setUnknownCategory] = useState(false);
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
    const id = setTimeout(() => setLanguage(languageInput.trim()), 300);
    return () => clearTimeout(id);
  }, [languageInput]);

  const params = useCallback(
    (next?: string | null) => {
      const p = new URLSearchParams();
      if (category) p.set("category", category);
      if (level) p.set("level", level);
      if (audience) p.set("audience", audience);
      if (language) p.set("language", language);
      if (q) p.set("q", q);
      if (format) p.set("format", format);
      if (free) p.set("free", "1");
      p.set("sort", sort);
      if (next) p.set("cursor", next);
      return p;
    },
    [category, level, audience, language, q, format, free, sort],
  );

  // Keep the filters in the address.
  useEffect(() => {
    const p = params();
    if (p.get("sort") === "new") p.delete("sort");
    const qs = p.toString();
    window.history.replaceState(window.history.state, "", `/education/courses${qs ? `?${qs}` : ""}`);
  }, [params]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setMoreError(false);
    try {
      const res = await fetch(`/api/user/education/courses?${params().toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: EduCourseCard[]; nextCursor?: string | null; unknownCategory?: boolean };
      if (id !== requestId.current) return;
      setItems(d.items ?? []);
      setCursor(d.nextCursor ?? null);
      setUnknownCategory(!!d.unknownCategory);
    } catch {
      if (id === requestId.current) {
        setItems([]);
        setCursor(null);
        setLoadError(true);
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await fetch(`/api/user/education/courses?${params(cursor).toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: EduCourseCard[]; nextCursor?: string | null };
      if (id !== requestId.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...(d.items ?? []).filter((i) => !seen.has(i.id))];
      });
      setCursor(d.nextCursor ?? null);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const current = categories.find((c) => c.slug === category) ?? null;
  const filtered = !!(category || level || audience || language || q || format || free);
  const clear = () => {
    setFormat("");
    setFree(false);
    setCategory("");
    setLevel("");
    setAudience("");
    setLanguageInput("");
    setLanguage("");
    setSearch("");
    setQ("");
  };

  return (
    <>
      <EduBack href="/education">{t("edu.backHome", "← Education")}</EduBack>

      <PageHeading
        title={current ? current.name : t("edu.cat.title", "Courses")}
        intro={
          current?.description ??
          t("edu.cat.intro", "Every published course. Times are shown in your own time zone.")
        }
      />

      {/* Subjects */}
      {categories.length > 0 && (
        <div
          role="group"
          aria-label={t("edu.cat.subjectLabel", "Subject")}
          className="mb-3 flex gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            aria-pressed={!category}
            onClick={() => setCategory("")}
            className={subjectClass(!category)}
          >
            {t("edu.cat.allSubjects", "All subjects")}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.slug}
              onClick={() => setCategory(c.slug)}
              className={subjectClass(category === c.slug)}
            >
              {c.emoji && <span aria-hidden>{c.emoji}</span>}
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[180px] flex-1">
          <span className="sr-only">{t("edu.cat.searchLabel", "Search courses")}</span>
          <SearchIcon />
          <input
            type="search"
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("edu.cat.searchPlaceholder", "Search by title, topic or teacher")}
            className={TEXT_INPUT}
          />
        </label>

        <div role="group" aria-label={t("edu.cat.sortLabel", "Sort")} className={PILL_GROUP}>
          <button type="button" aria-pressed={sort === "new"} onClick={() => setSort("new")} className={pillClass(sort === "new")}>
            {t("edu.cat.sortNew", "Newest")}
          </button>
          <button type="button" aria-pressed={sort === "soon"} onClick={() => setSort("soon")} className={pillClass(sort === "soon")}>
            {t("edu.cat.sortSoon", "Starting soon")}
          </button>
          <button
            type="button"
            aria-pressed={sort === "popular"}
            onClick={() => setSort("popular")}
            className={pillClass(sort === "popular")}
          >
            {t("edu.cat.sortPopular", "Popular")}
          </button>
          <button
            type="button"
            aria-pressed={sort === "rating"}
            onClick={() => setSort("rating")}
            className={pillClass(sort === "rating")}
          >
            {t("edu.cat.sortRating", "Top rated")}
          </button>
        </div>

        <select
          aria-label={t("edu.cat.formatLabel", "Format")}
          value={format}
          onChange={(e) => setFormat(e.target.value as EduCatalogueFilters["format"])}
          className={SELECT}
        >
          <option value="">{t("edu.cat.anyFormat", "Any format")}</option>
          <option value="one-to-one">{t("edu.cat.oneToOne", "One-to-one")}</option>
          <option value="group">{t("edu.cat.group", "Group classes")}</option>
        </select>

        <label
          className={
            "inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-[12.5px] font-medium transition-colors " +
            (free
              ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
              : "border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-[color:var(--color-text-muted)]")
          }
        >
          <input
            type="checkbox"
            checked={free}
            onChange={(e) => setFree(e.target.checked)}
            className="h-4 w-4 accent-[color:var(--color-brand)]"
          />
          {t("edu.cat.freeOnly", "Free only")}
        </label>

        <select aria-label={t("edu.cat.levelLabel", "Level")} value={level} onChange={(e) => setLevel(e.target.value)} className={SELECT}>
          <option value="">{t("edu.cat.anyLevel", "Any level")}</option>
          {EDU_LEVELS.map((l) => (
            <option key={l} value={l}>
              {levelLabel(t, l)}
            </option>
          ))}
        </select>

        <select
          aria-label={t("edu.cat.audienceLabel", "Who it's for")}
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          className={SELECT}
        >
          <option value="">{t("edu.cat.anyAudience", "Anyone")}</option>
          {EDU_AUDIENCES.map((a) => (
            <option key={a} value={a}>
              {audienceLabel(t, a)}
            </option>
          ))}
        </select>

        <label className="relative w-[170px]">
          <span className="sr-only">{t("edu.cat.languageLabel", "Language")}</span>
          <input
            type="text"
            value={languageInput}
            maxLength={40}
            onChange={(e) => setLanguageInput(e.target.value)}
            placeholder={t("edu.cat.languagePlaceholder", "Any language")}
            className="h-10 w-full rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[12.5px] placeholder:text-[color:var(--color-text-subtle)] focus:border-[color:var(--color-brand)] focus:outline-none"
          />
        </label>

        {filtered && (
          <button
            type="button"
            onClick={clear}
            className="text-[12.5px] font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]"
          >
            {t("edu.cat.clear", "Clear filters")}
          </button>
        )}
      </div>

      {loading ? (
        <CourseGridSkeleton />
      ) : items.length === 0 ? (
        loadError ? (
          <EduEmpty title={t("edu.cat.loadFailed", "Couldn't load the courses.")}>
            <button
              type="button"
              onClick={() => void load()}
              className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
            >
              {t("edu.retry", "Try again")}
            </button>
          </EduEmpty>
        ) : unknownCategory ? (
          <EduEmpty title={t("edu.cat.unknownCategory", "That subject doesn't exist.")}>
            <button
              type="button"
              onClick={() => setCategory("")}
              className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
            >
              {t("edu.cat.allSubjects", "All subjects")}
            </button>
          </EduEmpty>
        ) : filtered ? (
          <EduEmpty title={t("edu.cat.emptyFiltered", "No courses match these filters.")} />
        ) : (
          <EduEmpty
            title={t("edu.cat.empty", "No courses yet")}
            blurb={t("edu.cat.emptyBlurb", "Verified teachers are getting their first courses ready.")}
          >
            <Link href="/education/teachers" className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline">
              {t("edu.home.teachersTitle", "Meet the teachers")}
            </Link>
          </EduEmpty>
        )
      ) : (
        <CourseGrid courses={items} />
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

function subjectClass(on: boolean): string {
  return (
    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors " +
    (on
      ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

export function SearchIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--color-text-subtle)]"
    >
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M13 13l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
