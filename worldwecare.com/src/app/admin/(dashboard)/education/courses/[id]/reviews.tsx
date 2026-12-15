"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/site/locale-context";
import { Stars } from "@/components/site/edu-extra-parts";
import type { listReviewsAdmin } from "@/lib/course-reviews";
import { Pill, SectionTitle, When, postJson, type ReasonRequest } from "../../shared";

type AdminReview = Awaited<ReturnType<typeof listReviewsAdmin>>[number];

/**
 * The course's reviews for the Education team: every one, hidden ones
 * included and marked with the reason. "Hide" takes a reason (at least
 * 3 characters) that the member who wrote it is told; a hidden review
 * isn't shown or counted. "Edited since hidden" flags one the author
 * changed afterwards, so it is worth another look before "Restore".
 */
export function CourseReviewsAdmin({
  courseId,
  openReason,
  closeReason,
  notify,
  onChanged,
}: {
  courseId: string;
  /** After a hide or restore, e.g. to refresh the course's history. */
  onChanged?: () => void;
  openReason: (r: ReasonRequest) => void;
  closeReason: () => void;
  notify: (ok: boolean, msg: string) => void;
}) {
  const t = useT();
  const failed = t("admin.edu.failed", "That didn't work. Try again.");
  const [items, setItems] = useState<AdminReview[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(false);
    const res = await fetch(`/api/admin/education/courses/${courseId}/reviews`, { cache: "no-store" }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as { items?: AdminReview[] } | null;
    if (!res?.ok || !d?.items) {
      setLoadError(true);
      return;
    }
    setItems(d.items);
  }, [courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (r: AdminReview, action: "hide" | "restore", reason?: string): Promise<string | null> => {
    const res = await postJson<{ items: AdminReview[] }>(
      `/api/admin/education/courses/${courseId}/reviews/${r.id}`,
      { action, ...(reason && { reason }) },
      failed,
    );
    if (!res.ok) {
      if (res.status === 404) await load();
      return res.error;
    }
    setItems(res.data.items);
    onChanged?.();
    notify(
      true,
      action === "hide"
        ? t("admin.edu.reviews.hidden", "Review hidden. The member who wrote it has been told why.")
        : t("admin.edu.reviews.restored", "Review shown again."),
    );
    return null;
  };

  const startHide = (r: AdminReview) => {
    openReason({
      title: t("admin.edu.reviews.hideTitle", "Hide the review by {name}", { name: r.author.name }),
      confirmLabel: t("admin.edu.reviews.hide", "Hide"),
      intro: t(
        "admin.edu.reviews.hideIntro",
        "The review is no longer shown or counted in the rating. The member who wrote it is told, with your reason, and can change it.",
      ),
      label: t("admin.edu.reviews.reasonLabel", "Reason (the member reads this)"),
      minLength: 3,
      danger: true,
      submit: async (reason) => {
        const err = await act(r, "hide", reason);
        if (!err) closeReason();
        return err;
      },
    });
  };

  const restore = async (r: AdminReview) => {
    if (busy) return;
    setBusy(r.id);
    const err = await act(r, "restore");
    setBusy(null);
    if (err) notify(false, err);
  };

  const shown = items?.filter((r) => !r.hiddenAt) ?? [];
  const hiddenCount = (items?.length ?? 0) - shown.length;
  const average = shown.length ? shown.reduce((a, r) => a + r.rating, 0) / shown.length : null;

  return (
    <Card>
      <CardBody className="p-5 sm:p-6">
        <SectionTitle>
          {t("admin.edu.reviews.title", "Reviews")}
          {items && items.length > 0 && (
            <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">{items.length}</span>
          )}
        </SectionTitle>
        <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
          {t(
            "admin.edu.reviews.hint",
            "What students say about the course. A hidden review isn't shown or counted; its writer is told why.",
          )}
        </p>

        {items === null ? (
          loadError ? (
            <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
              {t("admin.edu.reviews.loadFailed", "Couldn't load the reviews.")}{" "}
              <button type="button" onClick={() => void load()} className="font-medium text-[color:var(--color-brand)] hover:underline">
                {t("admin.edu.retry", "Try again")}
              </button>
            </p>
          ) : (
            <div className="mt-3 space-y-2" aria-hidden>
              {[0, 1].map((i) => (
                <div key={i} className="h-[72px] animate-pulse rounded-[12px] bg-[color:var(--color-surface-muted)]" />
              ))}
            </div>
          )
        ) : items.length === 0 ? (
          <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
            {t("admin.edu.reviews.none", "No reviews yet.")}
          </p>
        ) : (
          <>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[color:var(--color-text-muted)]">
              {average !== null && (
                <span className="inline-flex items-center gap-1.5">
                  <Stars value={average} size={13} />
                  <span className="font-semibold tabular-nums text-[color:var(--color-text)]">{average.toFixed(1)}</span>
                </span>
              )}
              <span>
                {t("admin.edu.reviews.counted", "{n} counted", { n: shown.length.toLocaleString() })}
                {hiddenCount > 0 && ` · ${t("admin.edu.reviews.nHidden", "{n} hidden", { n: hiddenCount.toLocaleString() })}`}
              </span>
            </p>
            <ol className="mt-3 space-y-2">
              {items.map((r) => (
                <li
                  key={r.id}
                  className={
                    "rounded-[12px] border px-3.5 py-3 " +
                    (r.hiddenAt
                      ? "border-[color:var(--color-warning-soft)] bg-[color:var(--color-surface-muted)]"
                      : "border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)]")
                  }
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Stars value={r.rating} size={13} />
                    <span className="min-w-0 break-words text-[13.5px] font-medium">{r.author.name}</span>
                    <span className="text-[11.5px] text-[color:var(--color-text-subtle)] tabular-nums">
                      <When iso={r.createdAt} />
                    </span>
                    {r.hiddenAt && <Pill tone="warning">{t("admin.edu.reviews.hiddenPill", "Hidden")}</Pill>}
                    {r.editedSinceHidden && (
                      <Pill tone="brand">{t("admin.edu.reviews.editedPill", "Edited since hidden")}</Pill>
                    )}
                  </div>
                  {r.body ? (
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed">{r.body}</p>
                  ) : (
                    <p className="mt-1.5 text-[12.5px] italic text-[color:var(--color-text-subtle)]">
                      {t("admin.edu.reviews.starsOnly", "Stars only, no words.")}
                    </p>
                  )}
                  {r.reply && (
                    <div className="mt-2 rounded-[10px] bg-[color:var(--color-surface-hover)] px-3 py-2">
                      <p className="text-[11.5px] font-semibold text-[color:var(--color-text-muted)]">
                        {t("admin.edu.reviews.teacherReply", "The teacher's reply")}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-[12.5px]">{r.reply}</p>
                    </div>
                  )}
                  {r.hiddenAt && (
                    <p className="mt-2 text-[12px] text-[color:var(--color-text-muted)]">
                      <span className="font-medium">{t("admin.edu.reviews.hiddenOn", "Hidden")}</span>{" "}
                      <When iso={r.hiddenAt} withTime />
                      {r.hiddenReason && (
                        <>
                          {" · "}
                          <span className="break-words">{r.hiddenReason}</span>
                        </>
                      )}
                    </p>
                  )}
                  <div className="mt-2 flex justify-end">
                    {r.hiddenAt ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={busy === r.id}
                        disabled={busy !== null}
                        onClick={() => void restore(r)}
                      >
                        {t("admin.edu.reviews.restore", "Restore")}
                      </Button>
                    ) : (
                      <Button variant="danger" size="sm" disabled={busy !== null} onClick={() => startHide(r)}>
                        {t("admin.edu.reviews.hide", "Hide")}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </CardBody>
    </Card>
  );
}
