"use client";

/**
 * The pieces the Education pages share: the words for levels,
 * audiences and statuses, the course card, the class row, the teacher
 * avatar, local-time formatting and the "get verified to teach" card.
 *
 * Shapes come from src/lib/courses.ts and src/lib/teachers.ts as TYPES
 * only (erased at build time), so nothing from the database layer is
 * pulled into the browser bundle. The few constants the forms need are
 * repeated here for the same reason.
 *
 * LITERAL t() calls throughout, so the string extractor can see every
 * key (see aid-parts.tsx).
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CourseCard, CourseDetail, CourseSessionDto, SessionClassroom } from "@/lib/courses";
import type { TeacherProfileDto } from "@/lib/teachers";
import { serverText, type TFunction } from "@/lib/i18n-core";
import { Img } from "@/components/ui/img";
import { useLocale, useT } from "./locale-context";
import { RatingLine, RecordedBadge, RecordingConsentDialog } from "./edu-extra-parts";
import { isLocalPath } from "@/lib/local-path";

export type EduCourseCard = CourseCard;
export type EduCourseDetail = CourseDetail;
export type EduSession = CourseSessionDto;
export type EduTeacher = TeacherProfileDto;
export type EduLevel = CourseCard["level"];
export type EduAudience = CourseCard["audience"];
export type EduStatus = CourseCard["status"];

export interface EduCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  courseCount: number;
}

export const EDU_LEVELS: EduLevel[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "ALL_LEVELS"];
export const EDU_AUDIENCES: EduAudience[] = ["ADULTS", "TEENS", "CHILDREN", "ALL_AGES"];
/** Audiences that need a teacher verified to work with children. */
export const EDU_YOUNG: EduAudience[] = ["TEENS", "CHILDREN", "ALL_AGES"];

/** Mirrors COURSE_LIMITS in src/lib/courses.ts; the server checks again. */
export const EDU_LIMITS = {
  titleMin: 5,
  titleMax: 160,
  summaryMin: 10,
  summaryMax: 300,
  descriptionMin: 50,
  descriptionMax: 10000,
  languageMin: 2,
  languageMax: 40,
  maxStudentsMax: 1000,
  sessionTitleMin: 2,
  sessionTitleMax: 160,
  sessionDescriptionMax: 2000,
  sessionMinMinutes: 15,
  sessionMaxMinutes: 480,
} as const;

export const EDU_CARD =
  "rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card";
export const EDU_SECTION_LABEL =
  "text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]";
export const EDU_LABEL = "mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]";
export const EDU_HINT = "mt-1 block text-[11.5px] text-[color:var(--color-text-subtle)]";
export const EDU_FIELD =
  "h-11 w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[14px] outline-none focus:border-[color:var(--color-brand)]";
export const EDU_BOX =
  "space-y-3 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-3.5";
export const EDU_PRIMARY_LINK =
  "inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-5 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]";
export const EDU_SECONDARY_LINK =
  "inline-flex h-10 items-center rounded-full border border-[color:var(--color-border)] px-4 text-[13px] font-semibold text-[color:var(--color-text)] transition-colors hover:border-[color:var(--color-brand)]";
export const EDU_LINK_BTN =
  "inline-flex h-9 items-center gap-1.5 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[13px] font-medium text-[color:var(--color-text)] transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]";

/* ── words ──────────────────────────────────────────────────── */

export function levelLabel(t: TFunction, level: EduLevel): string {
  switch (level) {
    case "BEGINNER":
      return t("edu.level.beginner", "Beginner");
    case "INTERMEDIATE":
      return t("edu.level.intermediate", "Intermediate");
    case "ADVANCED":
      return t("edu.level.advanced", "Advanced");
    default:
      return t("edu.level.all", "All levels");
  }
}

export function audienceLabel(t: TFunction, audience: EduAudience): string {
  switch (audience) {
    case "ADULTS":
      return t("edu.audience.adults", "Adults");
    case "TEENS":
      return t("edu.audience.teens", "Teenagers (13–17)");
    case "CHILDREN":
      return t("edu.audience.children", "Children (under 13)");
    default:
      return t("edu.audience.allAges", "All ages");
  }
}

export function courseStatusLabel(t: TFunction, status: EduStatus): string {
  switch (status) {
    case "DRAFT":
      return t("edu.status.draft", "Draft");
    case "PENDING":
      return t("edu.status.pending", "Waiting for review");
    case "PUBLISHED":
      return t("edu.status.published", "Published");
    case "REJECTED":
      return t("edu.status.rejected", "Sent back");
    case "ARCHIVED":
      return t("edu.status.archived", "Archived");
    default:
      return t("edu.status.removed", "Taken down");
  }
}

/* ── money ──────────────────────────────────────────────────── */

/**
 * A course price in the viewer's locale: 1500 + "usd" → "$15.00".
 * Prices are in cents; the currency is the platform's (lower case).
 */
export function formatPrice(cents: number, currency: string, locale: string): string {
  const cur = (currency || "usd").toUpperCase();
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: cur }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${cur}`;
  }
}

/** "Free", or the price. */
export function usePriceLabel(): (cents: number, currency: string) => string {
  const t = useT();
  const { locale } = useLocale();
  return (cents, currency) => (cents > 0 ? formatPrice(cents, currency, locale) : t("edu.pay.free", "Free"));
}

/** The price as a chip: brand-tinted when paid, quiet when free. */
export function PriceChip({ cents, currency }: { cents: number; currency: string }) {
  const price = usePriceLabel();
  return cents > 0 ? (
    <span className="inline-flex shrink-0 items-center rounded-full bg-[color:var(--color-brand-tint)] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[color:var(--color-brand-ink)]">
      {price(cents, currency)}
    </span>
  ) : (
    <Chip>{price(cents, currency)}</Chip>
  );
}

/* ── time ───────────────────────────────────────────────────── */

/**
 * The viewer's own time zone. "UTC" on the server and on the first
 * client render (so hydration matches), then the browser's zone.
 */
export function useViewerZone(): string {
  const [zone, setZone] = useState("UTC");
  useEffect(() => {
    try {
      setZone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    } catch {
      /* keep UTC */
    }
  }, []);
  return zone;
}

/** "Tue 15 Dec 2026, 19:00" in `zone`. */
export function formatWhen(
  iso: string,
  zone: string,
  locale: string,
  opts: { withZone?: boolean; timeOnly?: boolean } = {},
): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const base: Intl.DateTimeFormatOptions = opts.timeOnly
    ? { hour: "numeric", minute: "2-digit" }
    : { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" };
  try {
    return new Intl.DateTimeFormat(locale, { ...base, timeZone: zone, ...(opts.withZone ? { timeZoneName: "short" } : {}) }).format(d);
  } catch {
    try {
      return new Intl.DateTimeFormat("en-GB", { ...base, timeZone: "UTC" }).format(d) + " UTC";
    } catch {
      return d.toISOString();
    }
  }
}

/** A zone's readable name: "Europe/Lisbon" → "Lisbon". */
export function zoneCity(zone: string): string {
  const last = zone.split("/").pop() ?? zone;
  return last.replace(/_/g, " ");
}

/** The "When" line: the viewer's local date and time, ticking to the browser zone after hydration. */
export function LocalTime({ iso, withZone = false }: { iso: string; withZone?: boolean }) {
  const zone = useViewerZone();
  const { locale } = useLocale();
  return (
    <time dateTime={iso} className="tabular-nums">
      {formatWhen(iso, zone, locale, { withZone })}
    </time>
  );
}

/* ── pills ──────────────────────────────────────────────────── */

const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function CourseStatusPill({ status }: { status: EduStatus }) {
  const t = useT();
  const tone =
    status === "PUBLISHED"
      ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
      : status === "PENDING"
        ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
        : status === "REJECTED" || status === "REMOVED"
          ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
          : status === "DRAFT"
            ? "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
            : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]";
  return <span className={`${PILL} ${tone}`}>{courseStatusLabel(t, status)}</span>;
}

export function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-[11.5px] font-medium text-[color:var(--color-text-muted)]">
      {children}
    </span>
  );
}

export function CategoryChip({ category }: { category: NonNullable<CourseCard["category"]> }) {
  return (
    <Chip>
      {category.emoji && <span aria-hidden>{category.emoji}</span>}
      {category.name}
    </Chip>
  );
}

/* ── people ─────────────────────────────────────────────────── */

export function EduAvatar({ name, url, size = "md" }: { name: string; url: string | null; size?: "sm" | "md" | "lg" }) {
  const cls =
    size === "lg" ? "h-16 w-16 text-[20px]" : size === "md" ? "h-10 w-10 text-[13px]" : "h-8 w-8 text-[12px]";
  return url ? (
    <Img src={url} alt="" variant="thumb" className={`${cls} shrink-0 rounded-full object-cover`} />
  ) : (
    <span
      className={`${cls} flex shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] font-semibold text-[color:var(--color-brand-ink)]`}
    >
      {name.trim().slice(0, 2).toUpperCase() || "?"}
    </span>
  );
}

export function ChildrenBadge() {
  const t = useT();
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--color-success-soft)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-success-ink)]">
      <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path d="M5 10.5l3.2 3L15 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {t("edu.teacher.worksWithChildren", "Verified to teach children")}
    </span>
  );
}

/* ── the course card ────────────────────────────────────────── */

export function CourseCardView({
  course,
  showStatus = false,
  href,
  footer,
}: {
  course: CourseCard;
  showStatus?: boolean;
  href?: string;
  /** A last line inside the card, e.g. who in the family is enrolled. */
  footer?: React.ReactNode;
}) {
  const t = useT();
  const seats =
    course.maxStudents !== null
      ? course.isFull
        ? t("edu.card.full", "Full")
        : t("edu.card.seatsOf", "{n} of {max} places taken", { n: course.enrollmentCount, max: course.maxStudents })
      : course.enrollmentCount === 1
        ? t("edu.card.oneStudent", "1 student")
        : t("edu.card.nStudents", "{n} students", { n: course.enrollmentCount });
  return (
    <Link
      href={href ?? `/education/courses/${encodeURIComponent(course.slug)}`}
      className={`${EDU_CARD} group flex flex-col overflow-hidden transition-all hover:border-[color:var(--color-border-strong)] hover:shadow-[var(--shadow-card)]`}
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[color:var(--color-surface-muted)]">
        {course.coverUrl ? (
          <Img
            src={course.coverUrl}
            alt=""
            variant="thumb"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-[34px]"
            style={{ background: course.category?.color ? `${course.category.color}1f` : undefined }}
            aria-hidden
          >
            {course.category?.emoji ?? (
              // A graduation cap, line style.
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" className="text-[color:var(--color-text-muted)]">
                <path d="M2 9l10-5 10 5-10 5L2 9z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                <path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            )}
          </div>
        )}
        {(showStatus || course.enrolled) && (
          <div className="absolute left-2 top-2 flex gap-1">
            {showStatus && <CourseStatusPill status={course.status} />}
            {course.enrolled && (
              <span className={`${PILL} bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]`}>
                {t("edu.card.enrolled", "Enrolled")}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {course.category && <CategoryChip category={course.category} />}
          <Chip>{levelLabel(t, course.level)}</Chip>
          {course.isOneToOne && <Chip>{t("edu.card.oneToOne", "One-to-one")}</Chip>}
          <PriceChip cents={course.priceCents} currency={course.currency} />
        </div>
        <p className="mt-1.5 line-clamp-2 text-[14.5px] font-semibold leading-snug tracking-[-0.01em] group-hover:text-[color:var(--color-brand)]">
          {course.title}
        </p>
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[color:var(--color-text-muted)]">{course.summary}</p>
        {course.rating.count > 0 && (
          <div className="mt-1.5">
            <RatingLine rating={course.rating} compact size={12} />
          </div>
        )}
        <div className="mt-auto pt-3">
          <p className="flex items-center gap-2 text-[12.5px] text-[color:var(--color-text-muted)]">
            <EduAvatar name={course.teacher.name} url={course.teacher.avatarUrl} size="sm" />
            <span className="truncate font-medium text-[color:var(--color-text)]">{course.teacher.name}</span>
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
            {course.nextSessionAt ? (
              <span>
                {t("edu.card.next", "Next class:")} <LocalTime iso={course.nextSessionAt} />
              </span>
            ) : (
              <span>{t("edu.card.noUpcoming", "No upcoming classes")}</span>
            )}
            <span aria-hidden>·</span>
            <span className="tabular-nums">{seats}</span>
            <span aria-hidden>·</span>
            <span>{course.language}</span>
          </p>
          {footer && <div className="mt-2 border-t border-[color:var(--color-border-soft)] pt-2">{footer}</div>}
        </div>
      </div>
    </Link>
  );
}

export function CourseGrid<C extends CourseCard>({
  courses,
  showStatus = false,
  hrefFor,
  footerFor,
}: {
  courses: C[];
  showStatus?: boolean;
  hrefFor?: (c: C) => string;
  footerFor?: (c: C) => React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((c) => (
        <CourseCardView key={c.id} course={c} showStatus={showStatus} href={hrefFor?.(c)} footer={footerFor?.(c)} />
      ))}
    </div>
  );
}

export function CourseGridSkeleton({ n = 6 }: { n?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`${EDU_CARD} animate-pulse overflow-hidden`}>
          <div className="aspect-[16/9] w-full bg-[color:var(--color-surface-muted)]" />
          <div className="p-4">
            <div className="mb-2 h-4 w-2/3 rounded bg-[color:var(--color-surface-muted)]" />
            <div className="mb-1.5 h-3.5 w-full rounded bg-[color:var(--color-surface-muted)]" />
            <div className="h-3.5 w-1/2 rounded bg-[color:var(--color-surface-muted)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── a class row ────────────────────────────────────────────── */

/**
 * One class, in the viewer's time. Past and cancelled ones are greyed.
 * `teacherZone`, when it differs from the viewer's, adds the teacher's
 * own clock time underneath.
 */
export function SessionRow({
  session: s,
  teacherZone,
  showClassroomNote = false,
  teacherView = false,
  heading,
  footer,
  classHref,
  children,
}: {
  session: CourseSessionDto;
  teacherZone?: string | null;
  /** Without classroom details (older data), say the link will come. */
  showClassroomNote?: boolean;
  /** The teacher's own view: names the linked broadcast and the meeting site. */
  teacherView?: boolean;
  /** A line above the title, e.g. the course a class belongs to. */
  heading?: React.ReactNode;
  /** Below the class, e.g. "Join class". */
  footer?: React.ReactNode;
  /** The class page (chat, questions, recordings), for the teacher and enrolled learners. */
  classHref?: string | null;
  children?: React.ReactNode;
}) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const done = s.status !== "SCHEDULED";
  const cancelled = s.status === "CANCELLED";
  const differentZone = !!teacherZone && teacherZone !== zone;
  return (
    <li
      className={
        "flex flex-wrap items-start gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] p-3 " +
        (done ? "bg-[color:var(--color-surface-muted)] opacity-70" : "")
      }
    >
      <div className="min-w-0 flex-1 basis-[240px]">
        {heading && <div className="mb-0.5">{heading}</div>}
        <p className="flex flex-wrap items-center gap-1.5">
          <span className={`text-[14px] font-semibold ${cancelled ? "line-through" : ""}`}>{s.title}</span>
          {cancelled && (
            <span className={`${PILL} bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]`}>
              {t("edu.session.cancelled", "Cancelled")}
            </span>
          )}
          {s.status === "COMPLETED" && (
            <span className={`${PILL} bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]`}>
              {t("edu.session.finished", "Finished")}
            </span>
          )}
          {s.recorded && !cancelled && <RecordedBadge />}
        </p>
        <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
          <time dateTime={s.startsAt} className="tabular-nums">
            {formatWhen(s.startsAt, zone, locale)} – {formatWhen(s.endsAt, zone, locale, { timeOnly: true, withZone: true })}
          </time>
          <span aria-hidden> · </span>
          <span className="tabular-nums">{t("edu.session.minutes", "{n} min", { n: s.durationMin })}</span>
        </p>
        {differentZone && (
          <p className="mt-0.5 text-[11.5px] text-[color:var(--color-text-subtle)]">
            {t("edu.session.teacherTime", "{time} for the teacher ({zone})", {
              time: formatWhen(s.startsAt, teacherZone!, locale),
              zone: zoneCity(teacherZone!),
            })}
          </p>
        )}
        {s.description && (
          <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-snug text-[color:var(--color-text-muted)]">
            {s.description}
          </p>
        )}
        {cancelled && s.cancelledReason && (
          <p className="mt-1 text-[12.5px] text-[color:var(--color-danger-ink)]">
            {t("edu.session.reason", "Reason: {reason}", { reason: s.cancelledReason })}
          </p>
        )}
        {s.classroom && !cancelled ? (
          !done && <ClassroomLine classroom={s.classroom} teacher={teacherView} />
        ) : (
          showClassroomNote &&
          !done && (
            <p className="mt-1 text-[11.5px] italic text-[color:var(--color-text-subtle)]">
              {t("edu.session.classroomNote", "The classroom link will appear here.")}
            </p>
          )
        )}
        {footer && <div className="mt-2">{footer}</div>}
        {classHref && !cancelled && (
          <Link
            href={classHref}
            className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[color:var(--color-brand)] hover:underline"
          >
            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" aria-hidden>
              <path d="M3.5 5.5h13v8h-7l-3.5 3v-3h-2.5v-8z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            {done
              ? t("edu.classroom.openPast", "Class page: chat and recording")
              : t("edu.classroom.open", "Class page: chat and questions")}
          </Link>
        )}
      </div>
      {children && <div className="flex max-w-full shrink-0 flex-wrap gap-1.5">{children}</div>}
    </li>
  );
}

/* ── joining a class (part 4) ───────────────────────────────── */

/** Mirrors the server's join window (src/lib/courses.ts): 15 minutes either side of the class. */
const JOIN_EARLY_MS = 15 * 60_000;
const JOIN_LATE_MS = 15 * 60_000;

/**
 * Whether "Join class" shows. The server's `joinOpen` on the first
 * render (so hydration matches), then the browser's clock every 30
 * seconds, so a page left open lets the learner in on time. The server
 * checks again when they press it.
 */
export function useJoinOpen(s: CourseSessionDto): boolean {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!s.classroom || s.status === "CANCELLED") return false;
  if (now === null) return s.classroom.joinOpen;
  const start = new Date(s.startsAt).getTime();
  const end = new Date(s.endsAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return s.classroom.joinOpen;
  return now >= start - JOIN_EARLY_MS && now <= end + JOIN_LATE_MS;
}

export function LiveBadge() {
  const t = useT();
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--color-danger)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-on-danger)]">
      <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-surface)]" aria-hidden />
      {t("edu.class.liveBadge", "LIVE")}
    </span>
  );
}

/**
 * How a class happens: one of the teacher's broadcasts (with LIVE while
 * it's on air) and/or a video meeting. The teacher also sees which
 * broadcast and which meeting site; learners reach either only through
 * "Join class", which records attendance.
 */
export function ClassroomLine({ classroom: c, teacher = false }: { classroom: SessionClassroom; teacher?: boolean }) {
  const t = useT();
  if (!c.liveStream && !c.meetingUrl) {
    return (
      <p className="mt-1.5 text-[12px] italic text-[color:var(--color-text-subtle)]">
        {teacher
          ? t("edu.class.teacherNoLink", "No way to join yet. Edit the class to add a meeting link or link a broadcast.")
          : t("edu.class.noLinkYet", "The teacher will add how to join before the class.")}
      </p>
    );
  }
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[color:var(--color-text-muted)]">
      <span className="sr-only">{t("edu.class.howLabel", "How the class happens:")}</span>
      {c.liveStream && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 font-medium">
          <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden>
            <circle cx="10" cy="10" r="2.5" fill="currentColor" />
            <path d="M5.5 5.5a6.4 6.4 0 000 9M14.5 5.5a6.4 6.4 0 010 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          {teacher ? (
            <Link href={`/live/${encodeURIComponent(c.liveStream.slug)}`} className="hover:text-[color:var(--color-brand)] hover:underline">
              {t("edu.class.liveNamed", "Live broadcast: {title}", { title: c.liveStream.title })}
            </Link>
          ) : (
            t("edu.class.live", "Live broadcast")
          )}
          {c.liveStream.status === "LIVE" && <LiveBadge />}
        </span>
      )}
      {c.meetingUrl && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 font-medium">
          <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden>
            <rect x="2.5" y="5.5" width="10.5" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
            <path d="M13 9l4.5-2.5v7L13 11" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          {teacher
            ? t("edu.class.meetingAt", "Video meeting on {host}", { host: hostOf(c.meetingUrl) })
            : t("edu.class.meeting", "Video meeting")}
        </span>
      )}
    </div>
  );
}

/** Someone who can join: "self" or a child's id, and the name to show. */
export interface JoinLearner {
  key: string;
  label: string;
}

/**
 * "Join class" for one class. POSTs /join (which records attendance),
 * then goes where the server says: a broadcast is a page on this site;
 * a meeting opens in a new tab, with a link to open it by hand in case
 * the browser blocked the tab.
 *
 * `learners` are the enrolled ones. With one, it's used without asking;
 * with several, a small chooser asks who is joining. The teacher joins
 * as themself at any time, to test the link.
 */
export function JoinClass({
  courseId,
  session: s,
  learners,
  isTeacher = false,
  notify,
}: {
  courseId: string;
  session: CourseSessionDto;
  learners: JoinLearner[];
  isTeacher?: boolean;
  notify: (msg: string) => void;
}) {
  const t = useT();
  const router = useRouter();
  const open = useJoinOpen(s);
  const [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  /** A recorded class: who is waiting to agree before joining. */
  const [consentFor, setConsentFor] = useState<{ learner: string | null } | null>(null);
  const c = s.classroom;
  if (!c || s.status !== "SCHEDULED") return null;
  const hasLink = !!c.liveStream || !!c.meetingUrl;
  if (!hasLink) return null;
  if (!isTeacher && learners.length === 0) return null;
  // The teacher's own class: their broadcast's controls, or the meeting.
  // An ended broadcast has nothing to start (its recording is on the class page).
  const teacherStream = c.liveStream && c.liveStream.status !== "ENDED" ? c.liveStream : null;
  if (isTeacher && !teacherStream && !c.meetingUrl) return null;

  if (!open && !isTeacher) {
    return (
      <p className="text-[12px] text-[color:var(--color-text-subtle)]">
        {t("edu.class.joinFrom", "You can join from 15 minutes before the start.")}
      </p>
    );
  }

  const join = async (learner: string | null, recordingConsent = false) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/user/education/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(s.id)}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...(learner ? { learner } : {}), ...(recordingConsent ? { recordingConsent: true } : {}) }),
        },
      );
      const d = (await res.json().catch(() => ({}))) as { url?: string; kind?: "live" | "meeting"; error?: string; code?: string };
      if (res.status === 409 && d.code === "RECORDING_CONSENT") {
        // Recorded: ask first (the parent agrees for a child), then join again with consent.
        setChoosing(false);
        setConsentFor({ learner });
        return;
      }
      setConsentFor(null);
      if (!res.ok || !d.url) {
        notify(serverText(t, d?.error) || t("edu.class.joinFailed", "Couldn't join the class. Try again."));
        return;
      }
      setChoosing(false);
      if (d.kind === "live") {
        // A site path such as /live/<slug>; never follow anything else.
        if (isLocalPath(d.url)) router.push(d.url);
        return;
      }
      if (!/^https:\/\//i.test(d.url)) return;
      window.open(d.url, "_blank", "noopener,noreferrer");
      setOpened(d.url);
    } catch {
      notify(t("edu.network", "Network error. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const press = () => {
    if (isTeacher) void join(null);
    else if (learners.length === 1) void join(learners[0].key);
    else setChoosing((v) => !v);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={press}
          disabled={busy}
          aria-expanded={!isTeacher && learners.length > 1 ? choosing : undefined}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)] disabled:opacity-60"
        >
          {busy && (
            <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          )}
          {isTeacher
            ? teacherStream
              ? teacherStream.status === "LIVE"
                ? t("edu.class.openStudio", "Open studio")
                : t("edu.class.startClass", "Start class")
              : t("edu.class.openMeeting", "Open meeting")
            : t("edu.class.join", "Join class")}
        </button>
        {isTeacher && !open && (
          <span className="text-[11.5px] text-[color:var(--color-text-subtle)]">
            {t("edu.class.teacherOpenAnyTime", "Students can join from 15 minutes before the start; you can open it any time.")}
          </span>
        )}
      </div>

      {choosing && (
        <div
          role="group"
          aria-label={t("edu.class.whoJoining", "Who is joining?")}
          className="mt-2 rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-2.5"
        >
          <p className="text-[12px] font-medium text-[color:var(--color-text-muted)]">
            {t("edu.class.whoJoining", "Who is joining?")}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {learners.map((l) => (
              <button
                key={l.key}
                type="button"
                disabled={busy}
                onClick={() => void join(l.key)}
                className="inline-flex h-8 items-center rounded-full border border-[color:var(--color-border)] px-3 text-[12.5px] font-medium transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)] disabled:opacity-60"
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {consentFor && (
        <RecordingConsentDialog
          childName={
            consentFor.learner && consentFor.learner !== "self"
              ? (learners.find((l) => l.key === consentFor.learner)?.label ?? null)
              : null
          }
          loading={busy}
          onCancel={() => setConsentFor(null)}
          onAgree={() => void join(consentFor.learner, true)}
        />
      )}

      {opened && (
        <p className="mt-1.5 text-[12px] text-[color:var(--color-text-muted)]">
          {t("edu.class.meetingOpened", "The meeting opened in a new tab.")}{" "}
          <a href={opened} target="_blank" rel="noopener noreferrer" className="font-medium text-[color:var(--color-brand)] hover:underline">
            {t("edu.class.openAgain", "Open it again")}
          </a>
        </p>
      )}
    </div>
  );
}

/** Upcoming first (soonest at the top), then past and cancelled, most recent first. */
export function sortSessions(sessions: CourseSessionDto[]): CourseSessionDto[] {
  const upcoming = sessions
    .filter((s) => s.status === "SCHEDULED")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const rest = sessions
    .filter((s) => s.status !== "SCHEDULED")
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return [...upcoming, ...rest];
}

/* ── calls to action ────────────────────────────────────────── */

/** For a member who isn't a verified teacher: where to apply. */
export function TeachVerifyCard({ signedIn = true }: { signedIn?: boolean }) {
  const t = useT();
  const href = signedIn ? "/settings/verification" : `/login?next=${encodeURIComponent("/settings/verification")}`;
  return (
    <div className={`${EDU_CARD} p-6 sm:p-8`}>
      <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
        {t("edu.verify.title", "Teach on World We Care")}
      </h2>
      <p className="mt-1 max-w-[62ch] text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
        {t(
          "edu.verify.blurb",
          "Courses are taught by verified teachers. Apply under Settings → Verification; once you're approved you can write courses and schedule classes. Teaching children or teenagers needs a background check as part of the application.",
        )}
      </p>
      <Link href={href} className={`mt-4 ${EDU_PRIMARY_LINK}`}>
        {t("edu.verify.cta", "Get verified as a teacher")}
      </Link>
    </div>
  );
}

export function EduBack({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <nav className="mb-3 text-[13px]">
      <Link href={href} className="text-[color:var(--color-brand)] hover:underline">
        {children}
      </Link>
    </nav>
  );
}

export function EduEmpty({ title, blurb, children }: { title: string; blurb?: string; children?: React.ReactNode }) {
  return (
    <div className={`${EDU_CARD} px-5 py-12 text-center`}>
      <p className="text-[15px] font-semibold">{title}</p>
      {blurb && <p className="mx-auto mt-1 max-w-[46ch] text-[13px] text-[color:var(--color-text-muted)]">{blurb}</p>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/* ── the time zone picker ───────────────────────────────────── */

/**
 * Every IANA zone the browser knows (`Intl.supportedValuesOf`), filled
 * in after hydration so the server and the browser agree on the first
 * render. `value` is always an option, even before the list arrives.
 */
export function ZoneSelect({
  value,
  onChange,
  allowEmpty = false,
  emptyLabel,
  id,
  disabled,
}: {
  value: string;
  onChange: (zone: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
  id?: string;
  disabled?: boolean;
}) {
  const [zones, setZones] = useState<string[]>([]);
  useEffect(() => {
    let list: string[] = [];
    try {
      const withValues = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
      list = withValues.supportedValuesOf?.("timeZone") ?? [];
    } catch {
      list = [];
    }
    if (!list.includes("UTC")) list = ["UTC", ...list];
    setZones(list);
  }, []);
  const options = value && !zones.includes(value) ? [value, ...zones] : zones;
  return (
    <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={EDU_FIELD}>
      {allowEmpty && <option value="">{emptyLabel ?? ""}</option>}
      {options.map((z) => (
        <option key={z} value={z}>
          {z.replace(/_/g, " ")}
        </option>
      ))}
    </select>
  );
}

/** The browser's own zone, or "UTC". Call from an effect or handler, not during render. */
export function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}
