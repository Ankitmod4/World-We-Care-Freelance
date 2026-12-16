"use client";

/**
 * Teacher profile changes: the before/after card both admin pages use,
 * with "Looks fine" and "Put it back". Verified teachers' edits are
 * already live (src/lib/teacher-profile-review.ts); this is the team's
 * look afterwards.
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import { useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Img } from "@/components/ui/img";
import { useT } from "@/components/site/locale-context";
import type { getTeacherProfileReview, listTeacherProfileChanges } from "@/lib/teacher-profile-review";
import { When, postJson, type ReasonRequest } from "../shared";

export type TeacherChangeList = Awaited<ReturnType<typeof listTeacherProfileChanges>>;
export type TeacherChangeItem = TeacherChangeList["items"][number];
export type TeacherReviewDetail = Awaited<ReturnType<typeof getTeacherProfileReview>>;
type Field = TeacherChangeItem["changes"][number]["field"];
type T = ReturnType<typeof useT>;

/** "Put it back" needs this many characters; the teacher reads it. */
export const REVERT_MIN = 5;

export function fieldLabels(t: T): Record<Field, string> {
  return {
    headline: t("admin.edu.teachers.fHeadline", "Headline"),
    bio: t("admin.edu.teachers.fBio", "About"),
    subjects: t("admin.edu.teachers.fSubjects", "Subjects"),
    languages: t("admin.edu.teachers.fLanguages", "Languages"),
    timezone: t("admin.edu.teachers.fTimezone", "Time zone"),
    website: t("admin.edu.teachers.fWebsite", "Website"),
    qualifications: t("admin.edu.teachers.fQualifications", "Qualifications"),
    experienceYears: t("admin.edu.teachers.fExperience", "Years teaching"),
  };
}

function Value({ v, t }: { v: string | number | null; t: T }) {
  if (v === null || v === "") {
    return <span className="italic text-[color:var(--color-text-subtle)]">{t("admin.edu.teachers.empty", "(empty)")}</span>;
  }
  return <span className="whitespace-pre-wrap break-words">{String(v)}</span>;
}

/** One teacher's changed fields side by side, with the two decisions. */
export function TeacherChangeCard({
  item,
  showOpen = false,
  openReason,
  closeReason,
  onDone,
  notify,
}: {
  item: TeacherChangeItem;
  /** In the queue: a link to the teacher's own page. */
  showOpen?: boolean;
  openReason: (r: ReasonRequest) => void;
  closeReason: () => void;
  /** After a decision, with the teacher's profile as it now stands (null when the change was already handled). */
  onDone: (detail: TeacherReviewDetail | null) => void;
  notify: (ok: boolean, msg: string) => void;
}) {
  const t = useT();
  const F = fieldLabels(t);
  const failed = t("admin.edu.failed", "That didn't work. Try again.");
  const [busy, setBusy] = useState(false);
  const url = `/api/admin/education/teacher-profiles/${item.teacher.id}`;

  const decide = async (decision: "approve" | "revert", reason?: string): Promise<string | null> => {
    const res = await postJson<TeacherReviewDetail>(url, { decision, changedAt: item.changedAt, ...(reason && { reason }) }, failed);
    if (!res.ok) {
      // Someone else decided, or the teacher changed it again: show where it stands.
      if (res.status === 409) onDone(null);
      return res.error;
    }
    notify(
      true,
      decision === "approve"
        ? t("admin.edu.teachers.approved", "Marked as fine.")
        : t("admin.edu.teachers.reverted", "Put back. The teacher has been told why."),
    );
    onDone(res.data);
    return null;
  };

  const approve = async () => {
    if (busy) return;
    setBusy(true);
    const err = await decide("approve");
    setBusy(false);
    if (err) notify(false, err);
  };

  const revert = () =>
    openReason({
      title: t("admin.edu.teachers.revertTitle", "Put {name}'s profile back?", { name: item.teacher.name }),
      intro: t(
        "admin.edu.teachers.revertIntro",
        "Every field in this change goes back to how it was before. The teacher is told, with your reason, and can edit it again.",
      ),
      label: t("admin.edu.teachers.reasonLabel", "Reason (the teacher reads this)"),
      minLength: REVERT_MIN,
      confirmLabel: t("admin.edu.teachers.revert", "Put it back"),
      danger: true,
      submit: async (reason) => {
        const err = await decide("revert", reason);
        if (!err) closeReason();
        return err;
      },
    });

  return (
    <Card>
      <CardBody className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          {item.teacher.avatarUrl ? (
            <Img src={item.teacher.avatarUrl} alt="" variant="thumb" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <span
              aria-hidden
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--color-surface-muted)] text-[14px] font-semibold text-[color:var(--color-text-muted)]"
            >
              {item.teacher.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-medium break-words">{item.teacher.name}</p>
            <p className="text-[12px] text-[color:var(--color-text-muted)] break-all">{item.teacher.email}</p>
          </div>
          <p className="text-[12px] text-[color:var(--color-text-muted)]">
            {t("admin.edu.teachers.changedOn", "Changed")} <When iso={item.changedAt} withTime />
          </p>
          {showOpen && (
            <Link
              href={`/admin/education/teachers/${item.teacher.id}`}
              className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
            >
              {t("admin.edu.open", "Open")}
            </Link>
          )}
        </div>

        {item.changes.length === 0 ? (
          <p className="mt-4 text-[13px] text-[color:var(--color-text-muted)]">
            {t("admin.edu.teachers.noFieldChanges", "Nothing differs from the earlier version any more.")}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {item.changes.map((c) => (
              <li key={c.field}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">{F[c.field]}</p>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-[10px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] px-3 py-2 text-[13px]">
                    <p className="mb-0.5 text-[11px] font-medium text-[color:var(--color-text-subtle)]">{t("admin.edu.teachers.before", "Before")}</p>
                    <Value v={c.before} t={t} />
                  </div>
                  <div className="rounded-[10px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-surface)] px-3 py-2 text-[13px]">
                    <p className="mb-0.5 text-[11px] font-medium text-[color:var(--color-warning-ink)]">{t("admin.edu.teachers.after", "Now live")}</p>
                    <Value v={c.after} t={t} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="danger" size="sm" disabled={busy} onClick={revert}>
            {t("admin.edu.teachers.revert", "Put it back")}
          </Button>
          <Button size="sm" loading={busy} onClick={() => void approve()}>
            {t("admin.edu.teachers.approve", "Looks fine")}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
