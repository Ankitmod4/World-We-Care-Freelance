"use client";

/**
 * Education, part 7: a course's reviews, on its page.
 *
 *  • the summary: the average, how many, and a bar per star (5 → 1);
 *  • the viewer's own review: write it, change it, or delete it, while
 *    `reviewBlockedReason` is null (the server says who may: someone who
 *    had a place, once a class has taken place; never the teacher);
 *  • everyone's reviews, newest first, with the teacher's reply under
 *    each and "Show more" for the next page;
 *  • the teacher: a reply box under each review (an empty reply removes it).
 *
 * Every call returns the whole first page again, so the list simply
 * takes what came back.
 */

import { useEffect, useState } from "react";
import type { CourseReviewDto, CourseReviewsResult } from "@/lib/course-reviews";
import { Button } from "@/components/ui/button";
import { serverText } from "@/lib/i18n-core";
import { ConfirmDialog } from "./confirm-dialog";
import { useLocale, useT } from "./locale-context";
import { EDU_CARD, EduAvatar } from "./edu-parts";
import { RatingLine, SkeletonLines, StarInput, Stars, eduFetch } from "./edu-extra-parts";

const REVIEW_MAX = 2000;
const REPLY_MAX = 1500;

const TEXTAREA =
  "w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[14px] leading-relaxed outline-none focus:border-[color:var(--color-brand)]";

function ReviewDate({ iso }: { iso: string }) {
  const { locale } = useLocale();
  const [text, setText] = useState("");
  useEffect(() => {
    try {
      setText(new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)));
    } catch {
      setText(iso.slice(0, 10));
    }
  }, [iso, locale]);
  return <time dateTime={iso}>{text}</time>;
}

export function CourseReviews({
  courseId,
  signedIn,
  onSummary,
}: {
  courseId: string;
  signedIn: boolean;
  /** Tells the page the new average after the viewer rates. */
  onSummary?: (s: { average: number | null; count: number }) => void;
}) {
  const t = useT();
  const base = `/api/user/education/courses/${encodeURIComponent(courseId)}/reviews`;
  const [data, setData] = useState<CourseReviewsResult | null>(null);
  const [more, setMore] = useState<CourseReviewDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  const take = (d: CourseReviewsResult) => {
    setData(d);
    setMore([]);
    setCursor(d.nextCursor);
    onSummary?.({ average: d.summary.average, count: d.summary.count });
  };

  useEffect(() => {
    let alive = true;
    void eduFetch<CourseReviewsResult>(t, base).then((r) => {
      if (!alive) return;
      if (r.ok && r.data) {
        setData(r.data);
        setCursor(r.data.nextCursor);
      } else setError(r.error);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  const startEdit = () => {
    setRating(data?.mine?.rating ?? 0);
    setBody(data?.mine?.body ?? "");
    setEditing(true);
    setError(null);
  };

  const save = async () => {
    if (!rating || busy) return;
    setBusy("save");
    const r = await eduFetch<CourseReviewsResult>(t, base, { body: { rating, body: body.trim() || null } });
    setBusy(null);
    if (!r.ok || !r.data) return setError(r.error);
    take(r.data);
    setEditing(false);
  };

  const remove = async () => {
    setBusy("delete");
    const r = await eduFetch<CourseReviewsResult>(t, base, { method: "DELETE" });
    setBusy(null);
    setConfirmDelete(false);
    if (!r.ok || !r.data) return setError(r.error);
    take(r.data);
  };

  const sendReply = async (id: string) => {
    setBusy(`reply:${id}`);
    const r = await eduFetch<CourseReviewsResult>(t, `${base}/${encodeURIComponent(id)}/reply`, { body: { reply: reply.trim() } });
    setBusy(null);
    if (!r.ok || !r.data) return setError(r.error);
    take(r.data);
    setReplyFor(null);
  };

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    const r = await eduFetch<CourseReviewsResult>(t, `${base}?cursor=${encodeURIComponent(cursor)}`);
    setLoadingMore(false);
    if (!r.ok || !r.data) return setError(r.error);
    setMore((m) => [...m, ...r.data!.items]);
    setCursor(r.data.nextCursor);
  };

  if (!data) {
    return (
      <section className={`${EDU_CARD} mt-4 p-5`} aria-busy="true">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.review.title", "Reviews")}</h2>
        {error ? (
          <p className="mt-2 text-[13px] text-[color:var(--color-danger-ink)]">{error}</p>
        ) : (
          <div className="mt-3">
            <SkeletonLines n={2} />
          </div>
        )}
      </section>
    );
  }

  const { summary } = data;
  const items = [...data.items, ...more];
  const maxBar = Math.max(1, ...summary.breakdown);
  const canWrite = signedIn && !data.reviewBlockedReason && !data.isTeacher;

  return (
    <section className={`${EDU_CARD} mt-4 p-5`} id="reviews">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.review.title", "Reviews")}</h2>
        <RatingLine rating={summary} />
      </div>

      {summary.count > 0 && (
        <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="text-center sm:pr-4">
            <p className="text-[34px] font-semibold leading-none tabular-nums">{summary.average?.toFixed(1)}</p>
            <div className="mt-1.5 flex justify-center">
              <Stars value={summary.average ?? 0} size={16} />
            </div>
            <p className="mt-1 text-[12px] text-[color:var(--color-text-muted)]">
              {summary.count === 1
                ? t("edu.review.oneRating", "1 rating")
                : t("edu.review.nRatings", "{n} ratings", { n: summary.count })}
            </p>
          </div>
          <ul className="space-y-1.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const n = summary.breakdown[star - 1] ?? 0;
              return (
                <li key={star} className="flex items-center gap-2 text-[12px] text-[color:var(--color-text-muted)]">
                  <span className="w-12 shrink-0 tabular-nums">{t("edu.review.starN", "{n} star", { n: star })}</span>
                  <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--color-surface-muted)]">
                    <span
                      className="block h-full rounded-full bg-[color:var(--color-warning)]"
                      style={{ width: `${(n / maxBar) * 100}%` }}
                    />
                  </span>
                  <span className="w-6 shrink-0 text-right tabular-nums">{n}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* The viewer's own review */}
      {signedIn && !data.isTeacher && (
        <div className="mt-4 rounded-[12px] border border-[color:var(--color-border-soft)] p-3.5">
          {editing ? (
            <div className="space-y-3">
              <p className="text-[13.5px] font-semibold">
                {data.mine ? t("edu.review.editTitle", "Change your review") : t("edu.review.writeTitle", "Rate this course")}
              </p>
              <StarInput value={rating} onChange={setRating} disabled={busy === "save"} />
              <div>
                <label htmlFor="review-body" className="mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
                  {t("edu.review.bodyLabel", "What was it like? (optional)")}
                </label>
                <textarea
                  id="review-body"
                  rows={4}
                  maxLength={REVIEW_MAX}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className={TEXTAREA}
                />
                <span className="mt-1 block text-right text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                  {body.length}/{REVIEW_MAX}
                </span>
              </div>
              <p className="text-[12px] text-[color:var(--color-text-subtle)]">
                {t("edu.review.publicNote", "Your name and review are shown on the course page. The teacher can reply.")}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setEditing(false)} disabled={busy === "save"}>
                  {t("edu.cancel", "Cancel")}
                </Button>
                <Button size="sm" onClick={() => void save()} loading={busy === "save"} disabled={!rating}>
                  {t("edu.review.post", "Post review")}
                </Button>
              </div>
            </div>
          ) : data.mine ? (
            <div>
              <p className="text-[12px] font-semibold text-[color:var(--color-text-muted)]">{t("edu.review.yours", "Your review")}</p>
              <ReviewBody review={data.mine} />
              {canWrite && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={startEdit}>
                    {t("edu.review.edit", "Edit")}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                    {t("edu.review.delete", "Delete")}
                  </Button>
                </div>
              )}
            </div>
          ) : canWrite ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-[13px] text-[color:var(--color-text-muted)]">
                {t("edu.review.invite", "Taking this course? Tell others what it's like.")}
              </p>
              <Button size="sm" onClick={startEdit}>
                {t("edu.review.writeTitle", "Rate this course")}
              </Button>
            </div>
          ) : (
            <p className="text-[13px] text-[color:var(--color-text-muted)]">
              {serverText(t, data.reviewBlockedReason) || t("edu.review.cantYet", "You can review this course once you've taken a class.")}
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-[13px] text-[color:var(--color-danger-ink)]">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="mt-4 text-[13px] text-[color:var(--color-text-muted)]">
          {t("edu.review.empty", "No reviews yet. Students can review once a class has taken place.")}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[color:var(--color-border-soft)]">
          {items.map((r) => (
            <li key={r.id} className="py-3.5 first:pt-0">
              <div className="flex items-start gap-3">
                <EduAvatar name={r.author.name} url={r.author.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="min-w-0 break-words text-[13.5px] font-semibold">{r.author.name}</span>
                    <Stars value={r.rating} size={12} />
                    <span className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                      <ReviewDate iso={r.createdAt} />
                    </span>
                  </p>
                  {r.body && (
                    <p className="mt-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{r.body}</p>
                  )}
                  {r.reply && replyFor !== r.id && (
                    <div className="mt-2 rounded-[10px] bg-[color:var(--color-surface-muted)] px-3 py-2">
                      <p className="text-[11.5px] font-semibold text-[color:var(--color-text-muted)]">
                        {t("edu.review.teacherReply", "The teacher replied")}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed">{r.reply}</p>
                    </div>
                  )}
                  {data.isTeacher &&
                    (replyFor === r.id ? (
                      <div className="mt-2 space-y-2">
                        <label htmlFor={`reply-${r.id}`} className="sr-only">
                          {t("edu.review.replyLabel", "Your public reply")}
                        </label>
                        <textarea
                          id={`reply-${r.id}`}
                          rows={3}
                          maxLength={REPLY_MAX}
                          value={reply}
                          onChange={(e) => setReply(e.target.value)}
                          placeholder={t("edu.review.replyPlaceholder", "Thank them, or answer what they raised. Everyone can read it.")}
                          className={TEXTAREA}
                        />
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button variant="secondary" size="sm" onClick={() => setReplyFor(null)} disabled={busy === `reply:${r.id}`}>
                            {t("edu.cancel", "Cancel")}
                          </Button>
                          <Button size="sm" loading={busy === `reply:${r.id}`} onClick={() => void sendReply(r.id)}>
                            {reply.trim() ? t("edu.review.sendReply", "Post reply") : t("edu.review.removeReply", "Remove reply")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyFor(r.id);
                          setReply(r.reply ?? "");
                        }}
                        className="mt-1.5 text-[12.5px] font-semibold text-[color:var(--color-brand)] hover:underline"
                      >
                        {r.reply ? t("edu.review.editReply", "Edit reply") : t("edu.review.reply", "Reply")}
                      </button>
                    ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {cursor && (
        <div className="mt-2 flex justify-center">
          <Button variant="secondary" size="sm" loading={loadingMore} onClick={() => void loadMore()}>
            {t("edu.review.more", "Show more reviews")}
          </Button>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t("edu.review.deleteTitle", "Delete your review?")}
          message={t("edu.review.deleteBody", "Your rating comes off the course. You can write a new one later.")}
          confirmLabel={t("edu.review.delete", "Delete")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={busy === "delete"}
          onConfirm={() => void remove()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </section>
  );
}

function ReviewBody({ review: r }: { review: CourseReviewDto }) {
  return (
    <div className="mt-1">
      <Stars value={r.rating} size={14} />
      {r.body && <p className="mt-1 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{r.body}</p>}
    </div>
  );
}
