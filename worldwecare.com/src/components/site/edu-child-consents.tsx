"use client";

/**
 * A child's consents, for their parent (under the child's plan and
 * report on /education/family): for each course the child is on, when
 * the parent agreed to them joining, and which classes the parent
 * agreed to be recorded.
 *
 *  • "Withdraw consent" takes the child off the course (the same as
 *    "Take out"). The teacher is told.
 *  • "Stop agreeing to recordings" clears the recording consent on
 *    classes that haven't ended, so the parent is asked again before the
 *    child takes part. Recordings of classes already over stay.
 *
 * GET /api/user/education/consents, POST …/consents/[enrollmentId] { action }.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import type { ChildConsentDto } from "@/lib/education-consent";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { useLocale, useT } from "./locale-context";
import { EDU_SECTION_LABEL, formatWhen, useViewerZone } from "./edu-parts";
import { SkeletonLines, eduFetch } from "./edu-extra-parts";

const BASE = "/api/user/education/consents";

export function ChildConsents({
  childId,
  childName,
  notify,
  onChanged,
}: {
  childId: string;
  childName: string;
  notify: (m: string) => void;
  /** After a withdrawal: the child's courses changed. */
  onChanged?: () => void;
}) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const [rows, setRows] = useState<ChildConsentDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<ChildConsentDto | null>(null);

  useEffect(() => {
    let alive = true;
    void eduFetch<{ consents: ChildConsentDto[] }>(t, BASE).then((r) => {
      if (!alive) return;
      if (r.ok && r.data) setRows(r.data.consents);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId]);

  const act = async (row: ChildConsentDto, action: "withdraw" | "stopRecordings") => {
    if (busy) return;
    setBusy(`${action}:${row.enrollmentId}`);
    const r = await eduFetch<{ consents: ChildConsentDto[]; cleared?: number }>(t, `${BASE}/${encodeURIComponent(row.enrollmentId)}`, { body: { action } });
    setBusy(null);
    if (!r.ok || !r.data) return notify(r.error ?? t("edu.actionFailed", "That didn't work. Try again."));
    setRows(r.data.consents);
    if (action === "withdraw") {
      setWithdrawing(null);
      onChanged?.();
      notify(t("edu.consent.withdrawn", "Consent withdrawn. {name} is off the course.", { name: childName }));
    } else {
      notify(t("edu.consent.recordingsStopped", "Done. You'll be asked again before {name} joins a recorded class.", { name: childName }));
    }
  };

  const mine = (rows ?? []).filter((r) => r.child.id === childId);
  const when = (iso: string) => formatWhen(iso, zone, locale);

  return (
    <section>
      <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{t("edu.consent.title", "Your consents")}</h3>
      {!rows ? (
        error ? (
          <p className="mt-1 text-[13px] text-[color:var(--color-danger-ink)]">{error}</p>
        ) : (
          <div className="mt-2">
            <SkeletonLines n={2} />
          </div>
        )
      ) : mine.length === 0 ? (
        <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
          {t("edu.consent.none", "{name} isn't on a course, so there's no consent to show.", { name: childName })}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {mine.map((row) => {
            const open = row.recordings.filter((r) => !r.ended);
            return (
              <li key={row.enrollmentId} className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3 text-[13px]">
                <Link
                  href={`/education/courses/${encodeURIComponent(row.course.slug)}`}
                  className="break-words font-semibold hover:text-[color:var(--color-brand)]"
                >
                  {row.course.title}
                </Link>
                <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                  {row.consentAt
                    ? t("edu.consent.joinedOn", "You agreed to {name} joining on {when}.", { name: childName, when: when(row.consentAt) })
                    : t("edu.consent.joinedEnrolled", "You enrolled {name} on {when}.", { name: childName, when: when(row.enrolledAt) })}
                </p>

                <p className={`${EDU_SECTION_LABEL} mt-2.5`}>{t("edu.consent.recordings", "Recorded classes")}</p>
                {row.recordings.length === 0 ? (
                  <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                    {row.upcomingRecorded > 0
                      ? t("edu.consent.askedLater", "{n} recorded classes coming up. You'll be asked to agree when {name} joins each one.", {
                          n: row.upcomingRecorded,
                          name: childName,
                        })
                      : t("edu.consent.noRecordings", "You haven't agreed to any recordings.")}
                  </p>
                ) : (
                  <ul className="mt-1 space-y-0.5">
                    {row.recordings.map((r) => (
                      <li key={r.sessionId} className="flex flex-wrap items-baseline gap-x-2 text-[12.5px]">
                        <span className="min-w-0 break-words font-medium">{r.title}</span>
                        <span className="text-[color:var(--color-text-muted)]">
                          {t("edu.consent.agreedOn", "agreed {when}", { when: when(r.agreedAt) })}
                          {r.ended ? ` · ${t("edu.consent.classOver", "class over")}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {open.length > 0 && (
                    <Button size="sm" variant="secondary" loading={busy === `stopRecordings:${row.enrollmentId}`} disabled={!!busy} onClick={() => void act(row, "stopRecordings")}>
                      {t("edu.consent.stopRecordings", "Stop agreeing to recordings")}
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => setWithdrawing(row)}>
                    {t("edu.consent.withdraw", "Withdraw consent")}
                  </Button>
                </div>
                {open.length === 0 && row.recordings.length > 0 && (
                  <p className="mt-1.5 text-[11.5px] text-[color:var(--color-text-subtle)]">
                    {t("edu.consent.alwaysAsked", "Those classes are over. You're asked again before every recorded class.")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {withdrawing && (
        <ConfirmDialog
          title={t("edu.consent.withdrawTitle", "Withdraw your consent for {name}?", { name: childName })}
          message={t(
            "edu.consent.withdrawBody",
            "{name} will be taken off \"{course}\" straight away and the teacher will be told. Their past work stays in your history. You can enrol them again later, which asks for your consent again. A paid place isn't refunded automatically.",
            { name: childName, course: withdrawing.course.title },
          )}
          confirmLabel={t("edu.consent.withdrawConfirm", "Withdraw and take off the course")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={busy === `withdraw:${withdrawing.enrollmentId}`}
          onConfirm={() => void act(withdrawing, "withdraw")}
          onCancel={() => setWithdrawing(null)}
        />
      )}
    </section>
  );
}
