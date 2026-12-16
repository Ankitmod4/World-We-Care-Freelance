"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { useT } from "@/components/site/locale-context";
import { useCanOpen } from "@/components/admin/admin-access";
import { Pill, ReasonModal, SectionTitle, When, eduAdminLabels, useToast, type ReasonRequest } from "../../shared";
import { TeacherChangeCard, fieldLabels, type TeacherReviewDetail } from "../parts";

const LINK = "text-[13px] font-medium text-[color:var(--color-brand)] hover:underline";

/** One teacher: the waiting change (if any), the live profile, verification, courses and history. */
export function TeacherReviewClient({ initial }: { initial: TeacherReviewDetail }) {
  const t = useT();
  const L = eduAdminLabels(t);
  const F = fieldLabels(t);
  const canOpen = useCanOpen();
  const toast = useToast();
  const [d, setD] = useState<TeacherReviewDetail>(initial);
  const [modal, setModal] = useState<ReasonRequest | null>(null);
  const id = d.teacher.id;

  const reload = useCallback(async () => {
    const res = await fetch(`/api/admin/education/teacher-profiles/${id}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setD((await res.json()) as TeacherReviewDetail);
  }, [id]);

  const courseTotal = Object.values(d.courses).reduce((a, n) => a + n, 0);
  const fields = Object.keys(F) as (keyof typeof F)[];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <header>
        <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
          <Link href="/admin/education/teachers" className="hover:underline">
            {t("admin.edu.teachers.title", "Teacher profile changes")}
          </Link>
        </p>
        <h1 className="mt-1 text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] break-words">{d.teacher.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href={`/education/teachers/${id}`} target="_blank" className={LINK}>
            {t("admin.edu.teachers.publicPage", "Public teacher page")} ↗
          </Link>
          {canOpen(`/admin/users/${id}`) && (
            <Link href={`/admin/users/${id}`} className={LINK}>
              {t("admin.support.openMember", "Open their member page")} →
            </Link>
          )}
          {d.verification && canOpen(`/admin/verifications/${d.verification.id}`) && (
            <Link href={`/admin/verifications/${d.verification.id}`} className={LINK}>
              {t("admin.edu.teachers.openVerification", "Open their verification")} →
            </Link>
          )}
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 space-y-4">
          {d.reviewPending ? (
            <TeacherChangeCard
              key={d.changedAt ?? "pending"}
              item={d}
              openReason={setModal}
              closeReason={() => setModal(null)}
              notify={(ok, msg) => toast.push(ok, msg)}
              onDone={(next) => (next ? setD(next) : void reload())}
            />
          ) : (
            <Card>
              <CardBody className="p-5">
                <p className="text-[14px] font-medium">{t("admin.edu.teachers.nothingWaiting", "No change waiting")}</p>
                <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
                  {d.reviewedAt ? (
                    <>
                      {t("admin.edu.teachers.lastLooked", "Last looked at")} <When iso={d.reviewedAt} withTime />
                    </>
                  ) : (
                    t("admin.edu.teachers.neverChanged", "The team hasn't had a change of this profile to look at.")
                  )}
                </p>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.edu.teachers.liveProfile", "The profile as it is now")}</SectionTitle>
              <dl className="mt-3 space-y-3">
                {fields.map((f) => {
                  const v = d.profile[f];
                  return (
                    <div key={f}>
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]">{F[f]}</dt>
                      <dd className="mt-0.5 text-[13.5px] whitespace-pre-wrap break-words">
                        {v === null || v === "" ? <span className="italic text-[color:var(--color-text-subtle)]">{t("admin.edu.teachers.empty", "(empty)")}</span> : String(v)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.edu.teachers.verification", "Teacher verification")}</SectionTitle>
              <div className="mt-2">
                {d.verification ? (
                  <Pill tone={d.verification.status === "APPROVED" ? "success" : "warning"} dot>
                    {L.verificationStatuses[d.verification.status] ?? d.verification.status}
                  </Pill>
                ) : (
                  <Pill tone="danger">{t("admin.edu.teachers.noVerification", "No teacher verification")}</Pill>
                )}
              </div>
              <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">
                {t("admin.edu.teachers.coursesN", "Courses: {n}", { n: courseTotal.toLocaleString() })}
                {(d.courses.PUBLISHED ?? 0) > 0 && ` · ${t("admin.edu.teachers.publishedN", "{n} published", { n: (d.courses.PUBLISHED ?? 0).toLocaleString() })}`}
              </p>
              {courseTotal > 0 && (
                <Link href={`/admin/education?filter=ALL&q=${encodeURIComponent(d.teacher.name)}`} className={`${LINK} mt-2 inline-block`}>
                  {t("admin.edu.teachers.seeCourses", "See their courses")} →
                </Link>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.edu.history", "History")}</SectionTitle>
              {d.history.length === 0 ? (
                <p className="mt-2 text-[13px] text-[color:var(--color-text-subtle)]">{t("admin.edu.teachers.noHistory", "Nobody has reviewed this profile yet.")}</p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {d.history.map((h) => (
                    <li key={h.id} className="text-[13px]">
                      <p>
                        <span className="font-medium">
                          {h.action === "TEACHER_PROFILE_REVERTED"
                            ? t("admin.edu.teachers.hReverted", "Put back")
                            : t("admin.edu.teachers.hReviewed", "Looked at: fine")}
                        </span>
                        {` · ${h.adminName}`}
                      </p>
                      {h.reason && <p className="mt-0.5 break-words text-[color:var(--color-text-muted)]">“{h.reason}”</p>}
                      <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                        <When iso={h.createdAt} withTime />
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <ReasonModal request={modal} onClose={() => setModal(null)} />
      {toast.node}
    </div>
  );
}
