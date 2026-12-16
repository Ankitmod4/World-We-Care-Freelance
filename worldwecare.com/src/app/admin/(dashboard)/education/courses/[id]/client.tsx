"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Img } from "@/components/ui/img";
import { useT } from "@/components/site/locale-context";
import { useCanOpen } from "@/components/admin/admin-access";
import {
  MaterialIcon,
  formatFileSize,
  materialType,
  materialTypeLabel,
  openMaterialFile,
} from "@/components/site/edu-material-parts";
import { cn } from "@/lib/utils";
import {
  AudiencePill,
  CategoryPill,
  LevelPill,
  Pill,
  ReasonModal,
  SectionTitle,
  StatusPill,
  When,
  eduAdminLabels,
  isChildAudience,
  postJson,
  useToast,
  type CourseDecision,
  type CourseDetail,
  type PostResult,
  type ReasonRequest,
} from "../../shared";
import { CourseReviewsAdmin } from "./reviews";
import { CourseClassroomAdmin } from "./classroom";

const DECISION_VARIANT: Record<CourseDecision, "primary" | "secondary" | "danger"> = {
  approve: "primary",
  restore: "primary",
  reject: "secondary",
  remove: "danger",
};

/**
 * One course, for the Education reviewer.
 *
 * Left: the course as students will see it, its classes and the
 * history. Right: the decision, the teacher and their verification
 * (with the children check), the details and the enrolments.
 *
 * Sending back and taking down need a reason the teacher reads.
 * Taking down also tells every enrolled student it is gone.
 *
 * Learning material: the teacher's files and links. Files open through
 * a five-minute link; "Remove" takes one down with a reason the
 * teacher is told.
 *
 * Reviews: every student review, with Hide (a reason the writer is
 * told) and Restore. See ./reviews.tsx.
 */
export function CourseDetailClient({ initial }: { initial: CourseDetail }) {
  const t = useT();
  const L = eduAdminLabels(t);
  const canOpen = useCanOpen();
  const toast = useToast();
  const [detail, setDetail] = useState(initial);
  const [modal, setModal] = useState<ReasonRequest | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const { item, teacherVerification: tv } = detail;
  const failed = t("admin.edu.failed", "That didn't work. Try again.");

  const reload = useCallback(async () => {
    const res = await fetch(`/api/admin/education/courses/${item.id}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setDetail((await res.json()) as CourseDetail);
  }, [item.id]);

  /** A failed write: say why, and when the course changed under us, show it as it is now. */
  const failedWith = async (r: Extract<PostResult<unknown>, { ok: false }>) => {
    if (r.status === 400 || r.status === 409) await reload();
    return r.error;
  };

  const decide = async (decision: CourseDecision, reason?: string): Promise<string | null> => {
    const r = await postJson<CourseDetail>(
      `/api/admin/education/courses/${item.id}/decision`,
      { decision, ...(reason && { reason }) },
      failed,
    );
    if (!r.ok) return failedWith(r);
    setDetail(r.data);
    toast.push(true, L.decisions[decision].done);
    return null;
  };

  /* ── learning material ── */

  type MaterialItem = CourseDetail["materials"][number];

  const openMaterial = async (m: MaterialItem) => {
    if (busy) return;
    setBusy(`open:${m.id}`);
    const err = await openMaterialFile(`/api/admin/education/courses/${item.id}/materials/${m.id}/link`, t);
    setBusy(null);
    if (err === "signin") toast.push(false, t("admin.edu.materials.signedOut", "Your session has ended. Sign in again."));
    else if (err) toast.push(false, err);
  };

  const startRemoveMaterial = (m: MaterialItem) => {
    setModal({
      title: t("admin.edu.materials.removeTitle", "Remove “{title}”", { title: m.title }),
      confirmLabel: t("admin.edu.materials.remove", "Remove"),
      intro: t(
        "admin.edu.materials.removeIntro",
        "The material is deleted for everyone. The teacher is told, with your reason.",
      ),
      label: t("admin.edu.reasonForTeacher", "Reason (the teacher reads this)"),
      minLength: 3,
      danger: true,
      submit: async (reason) => {
        const res = await fetch(`/api/admin/education/courses/${item.id}/materials/${m.id}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }).catch(() => null);
        const d = (await res?.json().catch(() => null)) as { error?: string } | null;
        if (!res?.ok) {
          if (res?.status === 404) await reload();
          return d?.error ?? failed;
        }
        await reload();
        setModal(null);
        toast.push(true, t("admin.edu.materials.removed", "Material removed. The teacher has been told."));
        return null;
      },
    });
  };

  const startDecision = (d: CourseDecision) => {
    if (d === "approve" || d === "restore") {
      setBusy(d);
      void decide(d).then((err) => {
        setBusy(null);
        if (err) toast.push(false, err);
      });
      return;
    }
    setModal({
      title: L.decisions[d].label,
      confirmLabel: L.decisions[d].label,
      intro:
        d === "reject"
          ? t(
              "admin.edu.rejectIntro",
              "The course goes back to the teacher with your note. They can change it and send it in again.",
            )
          : t(
              "admin.edu.removeIntro",
              "The course comes down for everyone. The teacher is told, with your reason. Enrolled students are told it is no longer available.",
            ),
      label: t("admin.edu.reasonForTeacher", "Reason (the teacher reads this)"),
      minLength: 5,
      danger: d === "remove",
      submit: async (reason) => {
        const err = await decide(d, reason);
        if (!err) setModal(null);
        return err;
      },
    });
  };

  /* ── shaping ── */

  const needsChildren = isChildAudience(item.audience);
  const teacherVerified = tv?.status === "APPROVED";
  const childrenOk = teacherVerified && tv?.worksWithChildren === true;
  const enrolled = detail.enrollments.ACTIVE ?? 0;
  const left = detail.enrollments.CANCELLED ?? 0;
  const removedStudents = detail.enrollments.REMOVED ?? 0;
  const childEnrolled = detail.childEnrollments ?? 0;
  const scheduledClasses = detail.sessions.filter((s) => s.status !== "CANCELLED").length;
  const onSite = item.status === "PUBLISHED" || item.status === "ARCHIVED";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="text-[12.5px]">
        <Link href="/admin/education" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← {t("admin.edu.back", "All courses")}
        </Link>
      </div>

      {/* Header */}
      <header>
        <div className="flex items-center gap-1.5 flex-wrap">
          <StatusPill status={item.status} L={L} />
          <CategoryPill category={item.category} />
          <AudiencePill audience={item.audience} L={L} />
          <LevelPill level={item.level} L={L} />
          {needsChildren && !childrenOk && <Pill tone="danger">{t("admin.edu.childrenCheckPill", "Children check failed")}</Pill>}
        </div>
        <h1 className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] break-words">{item.title}</h1>
        <p className="mt-1 text-[13.5px] text-[color:var(--color-text-muted)]">
          {item.teacher.name}
          {` · ${item.language}`}
        </p>
        <p className="mt-1 text-[11.5px] text-[color:var(--color-text-subtle)]">
          {t("admin.edu.createdOn", "Created")} <When iso={item.createdAt} withTime />
          {item.submittedAt && (
            <>
              {" · "}
              {t("admin.edu.submittedOn", "Sent in")} <When iso={item.submittedAt} withTime />
            </>
          )}
          {item.publishedAt && (
            <>
              {" · "}
              {t("admin.edu.publishedOn", "First published")} <When iso={item.publishedAt} withTime />
            </>
          )}
          {item.reviewedAt && (
            <>
              {" · "}
              {t("admin.edu.reviewedOn", "Last reviewed")} <When iso={item.reviewedAt} withTime />
            </>
          )}
          {item.updatedAt !== item.createdAt && (
            <>
              {" · "}
              {t("admin.edu.updatedOn", "Last changed")} <When iso={item.updatedAt} withTime />
            </>
          )}
        </p>
      </header>

      {/* The children check, above everything, when it fails. */}
      {needsChildren && !childrenOk && (
        <div className="rounded-[12px] bg-[color:var(--color-danger-soft)] border border-[color:var(--color-danger-soft)] px-4 py-3 text-[13.5px] text-[color:var(--color-danger-ink)]">
          <p className="font-semibold">{t("admin.edu.childrenWarnTitle", "This teacher isn't verified to teach children")}</p>
          <p className="mt-0.5">
            {t(
              "admin.edu.childrenWarn",
              "The course is for {audience}, which needs a teacher verified to work with children. Check their verification before publishing.",
              { audience: L.audiences[item.audience] },
            )}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-4 sm:space-y-6 min-w-0">
          {/* The course */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              {item.coverUrl && (
                <div className="mb-4">
                  <Img
                    src={item.coverUrl}
                    alt=""
                    className="max-h-80 w-full rounded-[10px] border border-[color:var(--color-border)] object-cover"
                  />
                </div>
              )}
              <p className="text-[15px] font-medium leading-relaxed break-words">{item.summary}</p>
              <p className="mt-3 text-[14px] leading-relaxed whitespace-pre-wrap break-words">{item.description}</p>
              {item.reviewNote && (item.status === "REJECTED" || item.status === "REMOVED") && (
                <div className="mt-4 rounded-[12px] bg-[color:var(--color-danger-soft)] border border-[color:var(--color-danger-soft)] px-3.5 py-3">
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--color-danger-ink)] font-semibold">
                    {t("admin.edu.reasonGiven", "Reason given to the teacher")}
                    {item.reviewedAt && (
                      <span className="font-normal normal-case tracking-normal">
                        {" · "}
                        <When iso={item.reviewedAt} withTime />
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-[13px] whitespace-pre-wrap break-words">{item.reviewNote}</p>
                </div>
              )}
              <dl className="mt-4 pt-3 border-t border-[color:var(--color-border-soft)] flex flex-wrap gap-x-6 gap-y-1 text-[12.5px]">
                <Stat label={t("admin.edu.classes", "Classes")} value={scheduledClasses} />
                <Stat label={t("admin.edu.enrolled", "Enrolled")} value={enrolled} />
                <div className="flex items-baseline gap-1.5">
                  <dt className="text-[color:var(--color-text-muted)]">{t("admin.edu.places", "Places")}</dt>
                  <dd className="font-semibold tabular-nums">
                    {item.maxStudents ? item.maxStudents.toLocaleString() : t("admin.edu.noLimit", "No limit")}
                  </dd>
                </div>
              </dl>
            </CardBody>
          </Card>

          {/* Classes */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>
                {t("admin.edu.classes", "Classes")}
                {detail.sessions.length > 0 && (
                  <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                    {detail.sessions.length}
                  </span>
                )}
              </SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("admin.edu.classesHint", "In your time zone. The teacher's is {tz}.", { tz: item.timezone })}
              </p>
              {detail.sessions.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.edu.noClasses", "No classes scheduled yet.")}
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {detail.sessions.map((s) => (
                    <li
                      key={s.id}
                      className={cn(
                        "rounded-[12px] border px-3.5 py-3",
                        s.status === "CANCELLED"
                          ? "bg-[color:var(--color-surface-muted)] border-[color:var(--color-border-soft)]"
                          : "bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]",
                      )}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <p
                          className={cn(
                            "text-[13.5px] font-medium break-words",
                            s.status === "CANCELLED" && "text-[color:var(--color-text-subtle)] line-through",
                          )}
                        >
                          {s.title}
                        </p>
                        <Pill tone={s.status === "CANCELLED" ? "danger" : s.status === "SCHEDULED" ? "brand" : "neutral"} dot>
                          {L.sessionStatuses[s.status] ?? s.status}
                        </Pill>
                      </div>
                      <p className="mt-0.5 text-[12px] text-[color:var(--color-text-muted)] tabular-nums">
                        <When iso={s.startsAt} withTime />
                        {" · "}
                        {t("admin.edu.minutes", "{n} min", { n: s.durationMin })}
                      </p>
                      {s.cancelledReason && (
                        <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">
                          {s.cancelledReason}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>

          {/* Learning material */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>
                {t("admin.edu.materials.title", "Learning material")}
                {detail.materials.length > 0 && (
                  <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                    {detail.materials.length}
                  </span>
                )}
              </SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t(
                  "admin.edu.materials.hint",
                  "Files and links the teacher shares with enrolled students. Files open for five minutes.",
                )}
              </p>
              {detail.materials.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.edu.materials.none", "No learning material.")}
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {detail.materials.map((m) => {
                    const type = materialType(m);
                    return (
                      <li
                        key={m.id}
                        className="rounded-[12px] border px-3.5 py-3 bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]"
                      >
                        <div className="flex items-start gap-3">
                          <MaterialIcon type={type} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13.5px] font-medium break-words">{m.title}</p>
                            <p className="mt-0.5 text-[12px] text-[color:var(--color-text-muted)]">
                              {materialTypeLabel(t, type)}
                              {m.kind === "FILE" && m.bytes !== null && ` · ${formatFileSize(m.bytes)}`}
                              {m.kind === "FILE" && m.fileName && (
                                <span className="break-all">{` · ${m.fileName}`}</span>
                              )}
                              {m.kind === "LINK" && m.url && <span className="break-all">{` · ${m.url}`}</span>}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[color:var(--color-text-subtle)]">
                              {m.session ? (
                                <>
                                  {t("admin.edu.materials.forClass", "For the class “{title}”", { title: m.session.title })}
                                  {" ("}
                                  <When iso={m.session.startsAt} withTime />
                                  {")"}
                                </>
                              ) : (
                                t("admin.edu.materials.general", "General, not for one class")
                              )}
                              {" · "}
                              {t("admin.edu.materials.added", "Added")} <When iso={m.createdAt} />
                            </p>
                            {m.note && (
                              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">
                                {m.note}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap justify-end gap-2">
                          {m.kind === "LINK" && m.url ? (
                            <a
                              href={m.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center rounded-[10px] border border-[color:var(--color-border)] px-3 text-[13px] font-medium hover:bg-[color:var(--color-surface-hover)]"
                            >
                              {t("admin.edu.materials.open", "Open")} ↗
                            </a>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={busy === `open:${m.id}`}
                              disabled={busy !== null}
                              onClick={() => void openMaterial(m)}
                            >
                              {t("admin.edu.materials.open", "Open")}
                            </Button>
                          )}
                          <Button variant="danger" size="sm" disabled={busy !== null} onClick={() => startRemoveMaterial(m)}>
                            {t("admin.edu.materials.remove", "Remove")}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardBody>
          </Card>

          <CourseClassroomAdmin courseId={item.id} sessions={detail.sessions} notify={(ok, msg) => toast.push(ok, msg)} />

          {/* Reviews */}
          <CourseReviewsAdmin
            courseId={item.id}
            openReason={setModal}
            closeReason={() => setModal(null)}
            notify={(ok, msg) => toast.push(ok, msg)}
            onChanged={() => void reload()}
          />

          {/* History */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>{t("admin.edu.history", "History")}</SectionTitle>
              {detail.history.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.edu.noHistory", "No reviewer has acted on it yet.")}
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {detail.history.map((h) => (
                    <li
                      key={h.id}
                      className="rounded-[12px] border px-3.5 py-3 bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <p className="text-[13.5px] font-medium">
                          {L.history[h.action] ?? h.action}
                          <span className="font-normal text-[color:var(--color-text-muted)]">
                            {" · "}
                            {h.adminName}
                          </span>
                        </p>
                        <span className="text-[11.5px] text-[color:var(--color-text-subtle)] tabular-nums">
                          <When iso={h.createdAt} withTime />
                        </span>
                      </div>
                      {h.reason && (
                        <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">{h.reason}</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right rail */}
        <div className="xl:col-span-1 space-y-4 sm:space-y-6">
          {/* Decision */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.edu.decision", "Decision")}</SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {item.status === "PENDING"
                  ? t("admin.edu.pendingHint", "Waiting for review. Students can't see it yet.")
                  : item.status === "DRAFT"
                    ? t("admin.edu.draftHint", "The teacher hasn't sent it in yet.")
                    : item.status === "REJECTED"
                      ? t("admin.edu.rejectedHint", "Sent back. It comes back here when the teacher sends it in again.")
                      : item.status === "ARCHIVED"
                        ? t("admin.edu.archivedHint", "The teacher archived it. Enrolled students can still see it.")
                        : L.statuses[item.status]}
              </p>
              {detail.actions.length === 0 ? (
                <p className="mt-3 text-[12.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.edu.noActions", "Nothing to decide right now.")}
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {detail.actions.map((d) => (
                    <Button
                      key={d}
                      variant={DECISION_VARIANT[d]}
                      size="sm"
                      loading={busy === d}
                      disabled={busy !== null}
                      onClick={() => startDecision(d)}
                    >
                      {L.decisions[d].label}
                    </Button>
                  ))}
                </div>
              )}
              <a
                href={`/education/courses/${item.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
              >
                {t("admin.edu.viewOnSite", "See it on the site")} ↗
              </a>
              {!onSite && (
                <p className="mt-1 text-[11.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.edu.notOnSiteHint", "It isn't published, so members won't find it there.")}
                </p>
              )}
            </CardBody>
          </Card>

          {/* Teacher */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.edu.teacher", "Teacher")}</SectionTitle>
              <p className="mt-2 text-[14px] font-medium">{item.teacher.name}</p>
              {tv ? (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Pill tone={teacherVerified ? "success" : tv.status === "SUSPENDED" || tv.status === "REJECTED" ? "danger" : "warning"} dot>
                      {L.verificationStatuses[tv.status] ?? tv.status}
                    </Pill>
                    {teacherVerified && tv.worksWithChildren && (
                      <Pill tone="success">{t("admin.edu.verifiedChildren", "Verified to teach children")}</Pill>
                    )}
                  </div>
                  {teacherVerified && !tv.worksWithChildren && (
                    <p className="mt-1.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                      {t("admin.edu.notChildren", "Not verified to work with children: adults only.")}
                    </p>
                  )}
                  {tv.subjects && (
                    <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)] break-words">
                      <span className="text-[color:var(--color-text-subtle)]">{t("admin.edu.subjects", "Subjects:")}</span> {tv.subjects}
                    </p>
                  )}
                  {tv.decidedAt && (
                    <p className="mt-1 text-[11.5px] text-[color:var(--color-text-subtle)]">
                      {t("admin.edu.decidedOn", "Decided")} <When iso={tv.decidedAt} />
                    </p>
                  )}
                  {canOpen(`/admin/verifications/${tv.id}`) && (
                    <Link
                      href={`/admin/verifications/${tv.id}`}
                      className="mt-2 block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                    >
                      {t("admin.edu.openVerification", "Open their verification")} →
                    </Link>
                  )}
                </>
              ) : (
                <p className="mt-1.5 text-[12.5px] text-[color:var(--color-danger)]">
                  {t("admin.edu.noVerification", "No teacher verification on file.")}
                </p>
              )}
              {canOpen(`/admin/users/${item.teacher.id}`) && (
                <Link
                  href={`/admin/users/${item.teacher.id}`}
                  className="mt-2 block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                >
                  {t("admin.edu.openMember", "Open their member page")} →
                </Link>
              )}
            </CardBody>
          </Card>

          {/* Details */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.edu.details", "Details")}</SectionTitle>
              <dl className="mt-2 space-y-1.5 text-[13px]">
                <Row label={t("admin.edu.category", "Category")}>
                  {item.category
                    ? `${item.category.emoji ? `${item.category.emoji} ` : ""}${item.category.name}`
                    : t("admin.edu.noCategory", "None")}
                </Row>
                <Row label={t("admin.edu.audience", "Audience")}>{L.audiences[item.audience]}</Row>
                <Row label={t("admin.edu.level", "Level")}>{L.levels[item.level]}</Row>
                <Row label={t("admin.edu.language", "Language")}>{item.language}</Row>
                <Row label={t("admin.edu.timezone", "Time zone")}>{item.timezone}</Row>
                <Row label={t("admin.edu.places", "Places")}>
                  {item.maxStudents ? item.maxStudents.toLocaleString() : t("admin.edu.noLimit", "No limit")}
                </Row>
              </dl>
            </CardBody>
          </Card>

          {/* Enrolments */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.edu.enrolments", "Enrolments")}</SectionTitle>
              <dl className="mt-2 space-y-1.5 text-[13px]">
                <Row label={L.enrollmentStatuses.ACTIVE}>{enrolled.toLocaleString()}</Row>
                <Row label={L.enrollmentStatuses.CANCELLED}>{left.toLocaleString()}</Row>
                <Row label={L.enrollmentStatuses.REMOVED}>{removedStudents.toLocaleString()}</Row>
              </dl>
              {childEnrolled > 0 && (
                <p className="mt-3 pt-3 border-t border-[color:var(--color-border-soft)] text-[12.5px] text-[color:var(--color-text-muted)]">
                  {childEnrolled === 1
                    ? t("admin.edu.oneChildEnrolled", "1 child enrolled by a parent")
                    : t("admin.edu.nChildrenEnrolled", "{n} children enrolled by parents", { n: childEnrolled.toLocaleString() })}
                </p>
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

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-[color:var(--color-text-muted)]">{label}</dt>
      <dd className="font-semibold tabular-nums">{value.toLocaleString()}</dd>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[color:var(--color-text-muted)]">{label}</dt>
      <dd className="font-medium text-right break-words min-w-0 tabular-nums">{children}</dd>
    </div>
  );
}
