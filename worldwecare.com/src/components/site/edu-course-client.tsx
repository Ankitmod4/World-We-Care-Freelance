"use client";

/**
 * /education/courses/[slug]: one course.
 *
 * What the viewer may do comes from `item.me`, worked out on the
 * server (src/lib/courses.ts), never re-derived here:
 *  • enrolled               → "You're enrolled" and Leave
 *  • enrollBlockedReason    → the sentence, in place of the button
 *  • otherwise              → Enrol
 *  • isTeacher              → "Manage this course"
 *
 * Enrol and Leave return the whole course again, so the page simply
 * replaces what it has with what came back.
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { serverText } from "@/lib/i18n-core";
import { Img } from "@/components/ui/img";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import {
  CategoryChip,
  Chip,
  CourseStatusPill,
  EDU_CARD,
  EDU_LINK_BTN,
  EDU_SECTION_LABEL,
  EduAvatar,
  EduBack,
  SessionRow,
  audienceLabel,
  levelLabel,
  sortSessions,
  useViewerZone,
  zoneCity,
  type EduCourseDetail,
} from "./edu-parts";

export function EduCourseClient({ item: initial, signedIn }: { item: EduCourseDetail; signedIn: boolean }) {
  const t = useT();
  const router = useRouter();
  const [toast, notify] = useToast();
  const [item, setItem] = useState<EduCourseDetail>(initial);
  const [busy, setBusy] = useState<"enroll" | "leave" | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const zone = useViewerZone();
  const me = item.me;
  const base = `/api/user/education/courses/${item.id}/enroll`;
  const signInHref = `/login?next=${encodeURIComponent(`/education/courses/${item.slug}`)}`;

  const act = async (kind: "enroll" | "leave") => {
    if (busy) return;
    setBusy(kind);
    try {
      const res = await fetch(base, { method: kind === "enroll" ? "POST" : "DELETE" });
      const d = (await res.json().catch(() => ({}))) as { item?: EduCourseDetail | null; error?: string };
      if (!res.ok) {
        notify(serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."));
        return;
      }
      if (kind === "leave") setConfirmLeave(false);
      if (!d.item) {
        // Left a course that is no longer on the catalogue: nothing to show here.
        router.push("/education/learning");
        return;
      }
      setItem(d.item);
      notify(
        kind === "enroll"
          ? t("edu.course.enrolledToast", "You're enrolled. You'll be told if a class changes.")
          : t("edu.course.leftToast", "You've left the course."),
      );
    } catch {
      notify(t("edu.network", "Network error. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const sessions = sortSessions(item.sessions);
  const upcoming = item.sessions.filter((s) => s.status === "SCHEDULED").length;
  const showRoomNote = me.enrolled || me.isTeacher;

  return (
    <>
      <EduBack href="/education/courses">{t("edu.course.back", "← All courses")}</EduBack>

      {me.isTeacher && item.status !== "PUBLISHED" && (
        <div
          role="status"
          className="mb-3 rounded-[14px] bg-[color:var(--color-warning-soft)] px-4 py-3 text-[13px] text-[color:var(--color-warning-ink)]"
        >
          <p className="font-semibold">
            {item.status === "DRAFT"
              ? t("edu.course.draftNote", "This is a draft. Only you can see it until it's published.")
              : item.status === "PENDING"
                ? t("edu.course.pendingNote", "Waiting for review. Only you can see it until it's published.")
                : item.status === "REJECTED"
                  ? t("edu.course.rejectedNote", "This course was sent back. Make the changes and send it again.")
                  : item.status === "ARCHIVED"
                    ? t("edu.course.archivedNote", "Archived: it's off the catalogue. Enrolled students can still see it.")
                    : t("edu.course.removedNote", "This course was taken down by the Education team.")}
          </p>
          {item.reviewNote && <p className="mt-0.5 leading-relaxed">{item.reviewNote}</p>}
        </div>
      )}

      <article className={`${EDU_CARD} overflow-hidden`}>
        {item.coverUrl && (
          <div className="aspect-[16/7] w-full overflow-hidden bg-[color:var(--color-surface-muted)]">
            <Img src={item.coverUrl} alt="" priority className="h-full w-full object-cover" />
          </div>
        )}

        <div className="p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.category && (
              <Link href={`/education/courses?category=${encodeURIComponent(item.category.slug)}`}>
                <CategoryChip category={item.category} />
              </Link>
            )}
            <Chip>{levelLabel(t, item.level)}</Chip>
            <Chip>{audienceLabel(t, item.audience)}</Chip>
            {me.isTeacher && <CourseStatusPill status={item.status} />}
          </div>

          <h1 className="mt-2.5 text-[22px] font-semibold leading-snug tracking-[-0.02em]">{item.title}</h1>
          <p className="mt-1 text-[14.5px] leading-relaxed text-[color:var(--color-text-muted)]">{item.summary}</p>

          {/* The teacher */}
          <Link
            href={`/education/teachers/${item.teacher.id}`}
            className="mt-4 flex items-center gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] p-3 transition-colors hover:border-[color:var(--color-brand)]"
          >
            <EduAvatar name={item.teacher.name} url={item.teacher.avatarUrl} />
            <span className="min-w-0">
              <span className="block text-[11.5px] text-[color:var(--color-text-subtle)]">
                {t("edu.course.taughtBy", "Taught by")}
              </span>
              <span className="block truncate text-[14px] font-semibold">{item.teacher.name}</span>
            </span>
            <span className="ml-auto shrink-0 text-[12.5px] font-medium text-[color:var(--color-brand)]">
              {t("edu.course.viewProfile", "View profile")}
            </span>
          </Link>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[color:var(--color-border-soft)] pt-3 text-[13px] sm:grid-cols-3">
            <Fact label={t("edu.course.language", "Language")}>{item.language}</Fact>
            <Fact label={t("edu.course.level", "Level")}>{levelLabel(t, item.level)}</Fact>
            <Fact label={t("edu.course.audience", "Who it's for")}>{audienceLabel(t, item.audience)}</Fact>
            <Fact label={t("edu.course.classSize", "Class size")}>
              {item.maxStudents === null
                ? t("edu.course.noLimit", "No limit")
                : t("edu.course.maxN", "Up to {n} students", { n: item.maxStudents })}
            </Fact>
            <Fact label={t("edu.course.enrolledLabel", "Enrolled")}>
              <span className="tabular-nums">
                {item.enrollmentCount === 1
                  ? t("edu.card.oneStudent", "1 student")
                  : t("edu.card.nStudents", "{n} students", { n: item.enrollmentCount })}
              </span>
              {item.isFull && (
                <span className="ml-1.5 font-semibold text-[color:var(--color-danger)]">{t("edu.card.full", "Full")}</span>
              )}
            </Fact>
            <Fact label={t("edu.course.teacherZone", "Teacher's time zone")}>{zoneCity(item.timezone)}</Fact>
          </dl>

          {/* Enrol / leave */}
          <div className="mt-4 border-t border-[color:var(--color-border-soft)] pt-4">
            {me.enrolled ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-success-soft)] px-3 py-1 text-[13px] font-medium text-[color:var(--color-success-ink)]">
                  {t("edu.course.youreEnrolled", "You're enrolled")}
                </span>
                <Button variant="secondary" size="sm" onClick={() => setConfirmLeave(true)} disabled={!!busy}>
                  {t("edu.course.leave", "Leave course")}
                </Button>
              </div>
            ) : me.enrollBlockedReason ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="flex items-start gap-1.5 text-[13px] leading-snug text-[color:var(--color-text-muted)]">
                  <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden className="mt-0.5 shrink-0">
                    <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.4" />
                    <path d="M10 9v4.5M10 6.5v.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                  <span>{serverText(t, me.enrollBlockedReason)}</span>
                </p>
                {!signedIn && (
                  <Link
                    href={signInHref}
                    className="inline-flex h-9 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
                  >
                    {t("edu.signIn", "Sign in")}
                  </Link>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Button loading={busy === "enroll"} onClick={() => void act("enroll")}>
                  {t("edu.course.enroll", "Enrol")}
                </Button>
                <span className="text-[12.5px] text-[color:var(--color-text-muted)]">
                  {t("edu.course.free", "Free. You can leave at any time.")}
                </span>
              </div>
            )}

            {me.isTeacher && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/education/teach/${item.id}`} className={EDU_LINK_BTN}>
                  {t("edu.course.manage", "Manage this course")}
                </Link>
              </div>
            )}
          </div>
        </div>
      </article>

      {/* About */}
      <section className={`${EDU_CARD} mt-4 p-5`}>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.course.about", "About this course")}</h2>
        <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{item.description}</p>
      </section>

      {/* Classes */}
      <section className={`${EDU_CARD} mt-4 p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.course.classes", "Classes")}</h2>
          <span className="text-[12.5px] tabular-nums text-[color:var(--color-text-muted)]">
            {upcoming === 1
              ? t("edu.course.oneUpcoming", "1 upcoming")
              : t("edu.course.nUpcoming", "{n} upcoming", { n: upcoming })}
          </span>
        </div>
        <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
          {zone === item.timezone
            ? t("edu.course.zoneSame", "Times are in your time zone ({zone}), the same as the teacher's.", {
                zone: zoneCity(zone),
              })
            : t("edu.course.zoneDiff", "Times are in your time zone ({zone}). The teacher is in {teacherZone}.", {
                zone: zoneCity(zone),
                teacherZone: zoneCity(item.timezone),
              })}
        </p>

        {sessions.length === 0 ? (
          <p className="mt-4 text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.course.noClasses", "No classes are scheduled yet.")}
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {sessions.map((s) => (
              <SessionRow key={s.id} session={s} teacherZone={item.timezone} showClassroomNote={showRoomNote} />
            ))}
          </ul>
        )}
      </section>

      {confirmLeave && (
        <ConfirmDialog
          title={t("edu.course.leaveTitle", "Leave this course?")}
          message={t("edu.course.leaveBody", "You'll stop getting updates about its classes. You can enrol again while it has room.")}
          confirmLabel={t("edu.course.leave", "Leave course")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={busy === "leave"}
          onConfirm={() => void act("leave")}
          onCancel={() => setConfirmLeave(false)}
        />
      )}

      {toast}
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className={EDU_SECTION_LABEL}>{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
