"use client";

/**
 * Education, parts 7–10 on the website: the pieces several pages share.
 *  • stars: a rating shown (cards, course page, teachers) and chosen (reviews);
 *  • progress: a learner's progress in one course, and its status pill;
 *  • the "Recorded" badge and the recording-consent dialog (joining a
 *    class the teacher records asks first; for a child, the parent agrees);
 *  • eduFetch: JSON calls with the server's error sentence.
 *
 * Shapes are the server's (src/lib/*), imported as TYPES only.
 * LITERAL t() calls throughout, so the string extractor sees every key.
 */

import { useEffect, useId } from "react";
import type { LearnerProgress } from "@/lib/learning-progress";
import type { RatingSummary } from "@/lib/course-reviews";
import { Button } from "@/components/ui/button";
import { serverText, type TFunction } from "@/lib/i18n-core";
import { useT } from "./locale-context";

export type EduProgress = LearnerProgress;
export type EduRating = RatingSummary;

/* ── calls ──────────────────────────────────────────────────── */

export interface EduResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  /** The server's sentence (translated when known), or a fallback. */
  error: string | null;
  code: string | null;
}

/** fetch + JSON. `body` FormData is sent as multipart; anything else as JSON. */
export async function eduFetch<T>(
  t: TFunction,
  url: string,
  init: { method?: string; body?: unknown } = {},
): Promise<EduResult<T>> {
  try {
    const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
    const res = await fetch(url, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      cache: "no-store",
      headers: init.body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : isForm ? (init.body as FormData) : JSON.stringify(init.body),
    });
    const d = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error: serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."),
        code: d?.code ?? null,
      };
    }
    return { ok: true, status: res.status, data: d, error: null, code: null };
  } catch {
    return { ok: false, status: 0, data: null, error: t("edu.network", "Network error. Try again."), code: null };
  }
}

/* ── stars ──────────────────────────────────────────────────── */

function StarIcon({ fill, size }: { fill: number; size: number }) {
  // fill: 0 (empty) to 1 (full); a half star clips the filled copy.
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className="shrink-0">
      <defs>
        <clipPath id={id}>
          <rect x="0" y="0" width={20 * fill} height="20" />
        </clipPath>
      </defs>
      <path
        d="M10 2.6l2.3 4.7 5.1.7-3.7 3.6.9 5.1L10 14.3l-4.6 2.4.9-5.1L2.6 8l5.1-.7L10 2.6z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {fill > 0 && (
        <path
          d="M10 2.6l2.3 4.7 5.1.7-3.7 3.6.9 5.1L10 14.3l-4.6 2.4.9-5.1L2.6 8l5.1-.7L10 2.6z"
          fill="currentColor"
          clipPath={`url(#${id})`}
        />
      )}
    </svg>
  );
}

/** Five stars for an average (half stars to the nearest 0.5). */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className="inline-flex items-center gap-[1px] text-[color:var(--color-warning)]">
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} size={size} fill={rounded >= i ? 1 : rounded >= i - 0.5 ? 0.5 : 0} />
      ))}
    </span>
  );
}

/** "★★★★½ 4.5 (12 reviews)", or "No reviews yet". `compact` drops the word. */
export function RatingLine({ rating, compact = false, size = 13 }: { rating: EduRating; compact?: boolean; size?: number }) {
  const t = useT();
  if (!rating.count || rating.average === null) {
    return compact ? null : (
      <span className="text-[12px] text-[color:var(--color-text-subtle)]">{t("edu.review.none", "No reviews yet")}</span>
    );
  }
  return (
    <span
      className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] text-[color:var(--color-text-muted)]"
      aria-label={t("edu.review.ariaRating", "Rated {avg} out of 5 from {n} reviews", { avg: rating.average, n: rating.count })}
    >
      <Stars value={rating.average} size={size} />
      <span className="font-semibold tabular-nums text-[color:var(--color-text)]">{rating.average.toFixed(1)}</span>
      <span className="whitespace-nowrap tabular-nums">
        {compact
          ? `(${rating.count})`
          : rating.count === 1
            ? t("edu.review.oneReview", "(1 review)")
            : t("edu.review.nReviews", "({n} reviews)", { n: rating.count })}
      </span>
    </span>
  );
}

/** Choose 1–5 stars. Radio buttons underneath, so it works with a keyboard. */
export function StarInput({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  const t = useT();
  const name = useId();
  const words = [
    t("edu.review.star1", "Poor"),
    t("edu.review.star2", "Fair"),
    t("edu.review.star3", "Good"),
    t("edu.review.star4", "Very good"),
    t("edu.review.star5", "Excellent"),
  ];
  return (
    <fieldset className="flex flex-wrap items-center gap-2" disabled={disabled}>
      <legend className="sr-only">{t("edu.review.yourRating", "Your rating")}</legend>
      <span className="inline-flex items-center text-[color:var(--color-warning)]">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded-md p-0.5 focus-within:ring-2 focus-within:ring-[color:var(--color-brand)]">
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
            />
            <span className="sr-only">{words[n - 1]}</span>
            <StarIcon size={26} fill={value >= n ? 1 : 0} />
          </label>
        ))}
      </span>
      {value > 0 && <span className="text-[13px] font-medium text-[color:var(--color-text-muted)]">{words[value - 1]}</span>}
    </fieldset>
  );
}

/* ── progress ───────────────────────────────────────────────── */

const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold";

export function CompletionPill({ status }: { status: EduProgress["status"] }) {
  const t = useT();
  return status === "COMPLETED" ? (
    <span className={`${PILL} bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]`}>
      {t("edu.progress.completed", "Completed")}
    </span>
  ) : status === "IN_PROGRESS" ? (
    <span className={`${PILL} bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]`}>
      {t("edu.progress.inProgress", "In progress")}
    </span>
  ) : status === "ENDED" ? (
    <span className={`${PILL} bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]`}>
      {t("edu.progress.ended", "Ended, not completed")}
    </span>
  ) : (
    <span className={`${PILL} bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]`}>
      {t("edu.progress.notStarted", "Not started")}
    </span>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={p}
      aria-label={label}
      className="h-2 w-full overflow-hidden rounded-full bg-[color:var(--color-surface-muted)]"
    >
      <div className="h-full rounded-full bg-[color:var(--color-brand)] transition-[width]" style={{ width: `${p}%` }} />
    </div>
  );
}

/**
 * One learner's progress in one course: the bar (how far through the
 * course it is), then classes attended, work handed in and the average mark.
 */
export function ProgressBlock({ progress: p, name }: { progress: EduProgress; name?: string | null }) {
  const t = useT();
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="min-w-0 break-words text-[12px] font-semibold text-[color:var(--color-text)]">
          {name ?? t("edu.progress.title", "Progress")}
        </span>
        <CompletionPill status={p.status} />
      </div>
      <ProgressBar
        percent={p.percent}
        label={t("edu.progress.through", "{p}% through the course", { p: p.percent })}
      />
      <p className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11.5px] tabular-nums text-[color:var(--color-text-muted)]">
        <span>{t("edu.progress.through", "{p}% through the course", { p: p.percent })}</span>
        <span>
          {t("edu.progress.attended", "Attended {a} of {h} classes held", { a: p.attended, h: p.classesHeld })}
        </span>
        {p.assignmentsTotal > 0 && (
          <span>
            {t("edu.progress.work", "Work: {d} of {n} handed in", { d: p.assignmentsDone, n: p.assignmentsTotal })}
          </span>
        )}
        {p.averageScore !== null && <span>{t("edu.progress.average", "Average mark {s}%", { s: p.averageScore })}</span>}
      </p>
    </div>
  );
}

/* ── recorded classes ───────────────────────────────────────── */

export function RecordedBadge() {
  const t = useT();
  return (
    <span
      className={`${PILL} gap-1 bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]`}
      title={t("edu.record.badgeHint", "The teacher records this class. You'll be asked to agree when you join.")}
    >
      <svg width="11" height="11" viewBox="0 0 20 20" fill="none" aria-hidden>
        <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="10" cy="10" r="3" fill="currentColor" />
      </svg>
      {t("edu.record.badge", "Recorded")}
    </span>
  );
}

/**
 * Asked before joining a recorded class. For a child, the parent agrees
 * on their behalf; the wording says so.
 */
export function RecordingConsentDialog({
  childName,
  loading,
  onAgree,
  onCancel,
}: {
  /** Set when a parent is joining for their child. */
  childName: string | null;
  loading: boolean;
  onAgree: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loading, onCancel]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="rec-consent-title">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={loading ? undefined : onCancel} />
      <div className="relative w-full rounded-t-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5 shadow-[var(--shadow-elevated)] sm:max-w-md sm:rounded-2xl">
        <div className="flex items-center gap-2">
          <RecordedBadge />
        </div>
        <h2 id="rec-consent-title" className="mt-2 text-[16px] font-semibold tracking-[-0.01em]">
          {t("edu.record.consentTitle", "This class is recorded")}
        </h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
          {childName
            ? t(
                "edu.record.consentChild",
                "The teacher records this class, so {name}'s voice, video and chat messages may be in the recording. Only the teacher and the course's students can watch it. As their parent or guardian, do you agree?",
                { name: childName },
              )
            : t(
                "edu.record.consentSelf",
                "The teacher records this class, so your voice, video and chat messages may be in the recording. Only the teacher and the course's students can watch it. Do you agree?",
              )}
        </p>
        <p className="mt-2 text-[12.5px] text-[color:var(--color-text-subtle)]">
          {t("edu.record.consentOff", "You can keep your camera and microphone off and still follow the class.")}
        </p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onCancel} disabled={loading}>
            {t("edu.cancel", "Cancel")}
          </Button>
          <Button className="flex-1" loading={loading} onClick={onAgree}>
            {t("edu.record.agree", "I agree, join")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── small things ───────────────────────────────────────────── */

/** "2 h 30 min", "45 min". */
export function hoursLabel(t: TFunction, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return t("edu.duration.hm", "{h} h {m} min", { h, m });
  if (h) return t("edu.duration.h", "{h} h", { h });
  return t("edu.duration.m", "{m} min", { m });
}

/** A skeleton block, for lists loading in. */
export function SkeletonLines({ n = 3 }: { n?: number }) {
  return (
    <div className="animate-pulse space-y-2" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="h-12 rounded-[12px] bg-[color:var(--color-surface-muted)]" />
      ))}
    </div>
  );
}
