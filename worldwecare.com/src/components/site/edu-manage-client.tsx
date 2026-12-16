"use client";

/**
 * /education/teach/[id]: the teacher's control room for one course.
 *
 *  • Review: where the course is in DRAFT → PENDING → PUBLISHED (or
 *    REJECTED with the team's note), "Send for review" when
 *    `me.canSubmit`, archive / unarchive, and delete while it has
 *    never been published.
 *  • Details: the course form, saved in place.
 *  • Classes: add, edit and cancel (with a reason students are sent).
 *    The teacher types a time in their own device's clock; it goes to
 *    the server as a UTC ISO string. Each class says how students join
 *    (a meeting link and/or one of the teacher's broadcasts), and has
 *    "Attendance" (who pressed Join) and a join button the teacher can
 *    use any time to test the link.
 *  • Students: the roster, with remove. A child (enrolled by a parent)
 *    shows their age and the parent; the teacher messages the parent,
 *    never the child, who has no account.
 *
 * Every course action answers with the whole course again, so the
 * page replaces what it has with what came back.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { serverText } from "@/lib/i18n-core";
import { utcToZonedInput } from "@/lib/timezone";
import { timeAgo } from "@/lib/time-ago";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./confession-parts";
import { useLocale, useT } from "./locale-context";
import { EduCourseForm } from "./edu-course-form";
import { EduPerformance } from "./edu-performance";
import { EduCurriculumEditor } from "./edu-curriculum-editor";
import { EduBookingPanel } from "./edu-booking";
import { EduStudentProgress } from "./edu-student-progress";
import {
  CourseStatusPill,
  EDU_CARD,
  EDU_HINT,
  EDU_LABEL,
  EDU_LIMITS,
  EDU_LINK_BTN,
  EDU_SECTION_LABEL,
  EduAvatar,
  EduBack,
  EDU_FIELD,
  JoinClass,
  SessionRow,
  browserZone,
  formatWhen,
  sortSessions,
  useViewerZone,
  zoneCity,
  type EduCategory,
  type EduCourseDetail,
  type EduSession,
} from "./edu-parts";

interface RosterStudent {
  id: string;
  /** The account to contact: the student, or a child's parent. */
  studentId: string;
  /** The student's name, or a child's first name. */
  name: string;
  avatarUrl: string | null;
  /** Set for a child: the parent, the only person the teacher deals with. */
  parent: { id: string; name: string } | null;
  /** A child's age this year, or null for an adult. */
  childAge: number | null;
  status: "ACTIVE" | "REMOVED";
  enrolledAt: string;
  removedReason: string | null;
}

const PANEL = "mt-3 rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-3";

export function EduManageClient({
  item: initial,
  categories,
  worksWithChildren,
}: {
  item: EduCourseDetail;
  categories: EduCategory[];
  worksWithChildren: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [toast, notify] = useToast();
  const [item, setItem] = useState<EduCourseDetail>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(initial.status === "DRAFT" || initial.status === "REJECTED");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const base = `/api/user/education/courses/${item.id}`;

  /** Run an action that answers with `{item}`; show the server's sentence on failure. */
  const act = async (key: string, url: string, method: "POST" | "PATCH", body?: unknown): Promise<boolean> => {
    if (busy) return false;
    setBusy(key);
    try {
      const res = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const d = (await res.json().catch(() => ({}))) as { item?: EduCourseDetail; error?: string };
      if (!res.ok || !d.item) {
        notify(serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."));
        return false;
      }
      setItem(d.item);
      return true;
    } catch {
      notify(t("edu.network", "Network error. Try again."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const refresh = useCallback(async () => {
    const res = await fetch(base, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = (await res.json().catch(() => null)) as { item?: EduCourseDetail } | null;
    if (d?.item) setItem(d.item);
  }, [base]);

  const submit = async () => {
    if (await act("submit", `${base}/submit`, "POST")) {
      notify(t("edu.manage.submitted", "Sent for review. You'll get a notification when the Education team decides."));
    }
  };
  const archive = async (archived: boolean) => {
    if (await act("archive", `${base}/archive`, "POST", { archived })) {
      notify(
        archived
          ? t("edu.manage.archivedToast", "Archived. It's off the catalogue.")
          : t("edu.manage.unarchivedToast", "It's back on the catalogue."),
      );
    }
  };
  const remove = async () => {
    if (busy) return;
    setBusy("delete");
    try {
      const res = await fetch(base, { method: "DELETE" });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        notify(serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."));
        setConfirmDelete(false);
        return;
      }
      router.push("/education/teach");
      router.refresh();
    } catch {
      notify(t("edu.network", "Network error. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const s = item.status;
  const canDelete = !item.publishedAt && item.enrollmentCount === 0 && (s === "DRAFT" || s === "REJECTED");
  const canAddClasses = s !== "ARCHIVED" && s !== "REMOVED";

  return (
    <>
      <EduBack href="/education/teach">{t("edu.teach.back", "← My teaching")}</EduBack>

      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={EDU_SECTION_LABEL}>{t("edu.manage.label", "Manage course")}</span>
            <CourseStatusPill status={s} />
          </div>
          <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.02em]">{item.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/education/courses/${encodeURIComponent(item.slug)}/materials`} className={EDU_LINK_BTN}>
            {item.me.materialCount !== null
              ? t("edu.materials.courseLink", "Learning material ({n})", { n: item.me.materialCount })
              : t("edu.materials.title", "Learning material")}
          </Link>
          <Link href={`/education/courses/${encodeURIComponent(item.slug)}/assignments`} className={EDU_LINK_BTN}>
            {t("edu.assign.courseLink", "Assignments and quizzes")}
          </Link>
          <Link href={`/education/courses/${encodeURIComponent(item.slug)}`} className={EDU_LINK_BTN}>
            {t("edu.manage.viewPage", "View course page")}
          </Link>
        </div>
      </header>

      {/* ── review ── */}
      <section className={`${EDU_CARD} p-5`}>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.manage.reviewTitle", "Status")}</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
          {s === "DRAFT"
            ? t(
                "edu.manage.draftBlurb",
                "A draft: only you can see it. Add its classes, then send it for review. The Education team checks every new course before it's published.",
              )
            : s === "PENDING"
              ? t("edu.manage.pendingBlurb", "Waiting for the Education team. You'll get a notification when they decide.")
              : s === "PUBLISHED"
                ? t("edu.manage.publishedBlurb", "On the catalogue. Members can find it and enrol. Changes you make here show straight away.")
                : s === "REJECTED"
                  ? t("edu.manage.rejectedBlurb", "Sent back by the Education team. Make the changes they ask for, then send it again.")
                  : s === "ARCHIVED"
                    ? t("edu.manage.archivedBlurb", "Archived: off the catalogue. Enrolled students can still see it. Put it back any time.")
                    : t("edu.manage.removedBlurb", "Taken down by the Education team. It can't be edited.")}
        </p>

        {item.reviewNote && (s === "REJECTED" || s === "REMOVED") && (
          <div className="mt-3 rounded-[12px] bg-[color:var(--color-danger-soft)] px-3.5 py-3 text-[13px] text-[color:var(--color-danger-ink)]">
            <p className="font-semibold">{t("edu.manage.noteFromTeam", "Note from the Education team")}</p>
            <p className="mt-0.5 whitespace-pre-wrap leading-relaxed">{item.reviewNote}</p>
          </div>
        )}

        {s === "REMOVED" && (
          <Link
            href={`/support/new?kind=APPEAL&targetType=COURSE&targetId=${encodeURIComponent(item.id)}`}
            className="mt-2 inline-block text-[12.5px] font-semibold text-[color:var(--color-brand)] hover:underline"
          >
            {t("support.appealLink", "Appeal this decision")}
          </Link>
        )}

        {s === "DRAFT" && item.sessions.length === 0 && !item.bookable && item.pacing !== "SELF_PACED" && (
          <p className="mt-2 text-[12.5px] text-[color:var(--color-text-subtle)]">
            {t("edu.manage.addClassFirst", "Tip: add at least one class before sending it, so reviewers and students know when it runs.")}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {item.me.canSubmit && (
            <Button size="sm" loading={busy === "submit"} disabled={!!busy} onClick={() => void submit()}>
              {s === "REJECTED" ? t("edu.manage.resubmit", "Send for review again") : t("edu.manage.submit", "Send for review")}
            </Button>
          )}
          {s === "PUBLISHED" && (
            <Button variant="secondary" size="sm" loading={busy === "archive"} disabled={!!busy} onClick={() => void archive(true)}>
              {t("edu.manage.archive", "Archive")}
            </Button>
          )}
          {s === "ARCHIVED" && (
            <Button size="sm" loading={busy === "archive"} disabled={!!busy} onClick={() => void archive(false)}>
              {t("edu.manage.unarchive", "Put back on the catalogue")}
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => setConfirmDelete(true)} className="text-[color:var(--color-danger)]">
              {t("edu.manage.delete", "Delete draft")}
            </Button>
          )}
        </div>
      </section>

      <EduCurriculumEditor courseId={item.id} slug={item.slug} pacing={item.pacing} />

      {/* ── details ── */}
      <section className={`${EDU_CARD} mt-4 overflow-hidden`}>
        <button
          type="button"
          aria-expanded={showDetails}
          onClick={() => setShowDetails((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        >
          <span>
            <span className="block text-[16px] font-semibold tracking-[-0.01em]">{t("edu.manage.details", "Course details")}</span>
            <span className="mt-0.5 block text-[12.5px] text-[color:var(--color-text-muted)]">
              {t("edu.manage.detailsBlurb", "Title, description, subject, level, age group, class size, cover and time zone.")}
            </span>
          </span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden
            className={`shrink-0 transition-transform ${showDetails ? "rotate-180" : ""}`}
          >
            <path d="M5 8l5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {showDetails && (
          <div className="border-t border-[color:var(--color-border-soft)]">
            <EduCourseForm
              key={item.id}
              categories={categories}
              worksWithChildren={worksWithChildren}
              edit={item}
              onSaved={(next) => {
                setItem(next);
                notify(t("edu.manage.saved", "Saved."));
              }}
            />
          </div>
        )}
      </section>

      {item.status !== "DRAFT" && item.status !== "PENDING" && <EduPerformance courseId={item.id} slug={item.slug} />}
      <EduBookingPanel item={item} />

      <Classes item={item} canAdd={canAddClasses} act={act} busy={busy} notify={notify} />

      <Roster item={item} onChanged={() => void refresh()} notify={notify} />
      {(item.status === "PUBLISHED" || item.status === "ARCHIVED") && <EduStudentProgress courseId={item.id} />}

      {confirmDelete && (
        <ConfirmDialog
          title={t("edu.manage.deleteTitle", "Delete this draft?")}
          message={t("edu.manage.deleteBody", "The course and its classes are deleted for good.")}
          confirmLabel={t("edu.manage.delete", "Delete draft")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={busy === "delete"}
          onConfirm={() => void remove()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {toast}
    </>
  );
}

/* ── classes ────────────────────────────────────────────────── */

type Act = (key: string, url: string, method: "POST" | "PATCH", body?: unknown) => Promise<boolean>;

function Classes({
  item,
  canAdd,
  act,
  busy,
  notify,
}: {
  item: EduCourseDetail;
  canAdd: boolean;
  act: Act;
  busy: string | null;
  notify: (msg: string) => void;
}) {
  const t = useT();
  const zone = useViewerZone();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<EduSession | null>(null);
  /** The class whose attendance list is open. */
  const [attendanceFor, setAttendanceFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const base = `/api/user/education/courses/${item.id}/sessions`;
  const sessions = sortSessions(item.sessions);

  const cancel = async () => {
    if (!cancelling) return;
    const ok = await act("cancelSession", `${base}/${cancelling.id}`, "POST", {
      action: "cancel",
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    });
    if (ok) {
      setCancelling(null);
      setReason("");
    }
  };

  return (
    <section className={`${EDU_CARD} mt-4 p-5`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{t("edu.course.classes", "Classes")}</h2>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
            {t("edu.manage.classesZone", "Times are in this device's time zone ({zone}). The course's zone is {courseZone}.", {
              zone: zoneCity(zone),
              courseZone: zoneCity(item.timezone),
            })}
          </p>
        </div>
        {canAdd && !adding && (
          <Button
            size="sm"
            onClick={() => {
              setAdding(true);
              setEditing(null);
            }}
          >
            {t("edu.manage.addClass", "Add a class")}
          </Button>
        )}
      </div>

      {adding && (
        <SessionForm
          courseId={item.id}
          session={null}
          act={act}
          busy={busy}
          onDone={() => setAdding(false)}
        />
      )}

      {sessions.length === 0 ? (
        !adding && (
          <p className="mt-4 text-[13px] text-[color:var(--color-text-muted)]">
            {canAdd
              ? t("edu.manage.noClasses", "No classes yet. Add the first one.")
              : t("edu.course.noClasses", "No classes are scheduled yet.")}
          </p>
        )
      ) : (
        <ul className="mt-4 space-y-2">
          {sessions.map((x) =>
            editing === x.id ? (
              <li key={x.id}>
                <SessionForm courseId={item.id} session={x} act={act} busy={busy} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <SessionRow
                key={x.id}
                session={x}
                teacherZone={item.timezone}
                teacherView
                classHref={`/education/courses/${encodeURIComponent(item.slug)}/classes/${encodeURIComponent(x.id)}`}
                footer={
                  <>
                    <JoinClass courseId={item.id} session={x} learners={[]} isTeacher notify={notify} />
                    {attendanceFor === x.id && (
                      <Attendance courseId={item.id} sessionId={x.id} onClose={() => setAttendanceFor(null)} />
                    )}
                  </>
                }
              >
                {x.status !== "CANCELLED" && (
                  <button
                    type="button"
                    aria-expanded={attendanceFor === x.id}
                    onClick={() => setAttendanceFor((v) => (v === x.id ? null : x.id))}
                    className={EDU_LINK_BTN}
                  >
                    {t("edu.class.attendance", "Attendance")}
                  </button>
                )}
                {x.status === "SCHEDULED" && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(x.id);
                        setAdding(false);
                      }}
                      className={EDU_LINK_BTN}
                    >
                      {t("edu.manage.editClass", "Edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCancelling(x);
                        setReason("");
                      }}
                      className={`${EDU_LINK_BTN} hover:border-[color:var(--color-danger)] hover:text-[color:var(--color-danger)]`}
                    >
                      {t("edu.manage.cancelClass", "Cancel class")}
                    </button>
                  </>
                )}
              </SessionRow>
            ),
          )}
        </ul>
      )}

      {cancelling && (
        <div className={PANEL}>
          <p className="text-[13px] font-medium">
            {t("edu.manage.cancelTitle", "Cancel “{title}”?", { title: cancelling.title })}
          </p>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
            {t("edu.manage.cancelBlurb", "Enrolled students get a notification. This can't be undone; add a new class to replace it.")}
          </p>
          <Textarea
            className="mt-2"
            rows={2}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("edu.manage.cancelReasonPlaceholder", "Why it's cancelled (optional, sent to students)")}
            aria-label={t("edu.manage.cancelReason", "Reason")}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setCancelling(null)} disabled={busy === "cancelSession"}>
              {t("edu.manage.keepClass", "Keep the class")}
            </Button>
            <Button variant="danger" size="sm" loading={busy === "cancelSession"} onClick={() => void cancel()}>
              {t("edu.manage.cancelClass", "Cancel class")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** One of the teacher's broadcasts, from GET /api/user/live/mine. */
interface MyStream {
  slug: string;
  title: string;
  status: "IDLE" | "LIVE" | "ENDED";
  category: { name: string; slug: string } | null;
}

/** https only, like the server (cleanMeetingUrl in src/lib/courses.ts). */
function meetingUrlOk(v: string): boolean {
  if (!v) return true;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Add a class (session null) or edit one. The time is typed in this device's zone and sent as UTC.
 * How students join: a meeting link (https) and/or one of the teacher's broadcasts. Editing sends
 * only what changed, so a class that has already started can still get its link.
 */
function SessionForm({
  courseId,
  session,
  act,
  busy,
  onDone,
}: {
  courseId: string;
  session: EduSession | null;
  act: Act;
  busy: string | null;
  onDone: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(session?.title ?? "");
  const [description, setDescription] = useState(session?.description ?? "");
  const [when, setWhen] = useState("");
  const [initialWhen, setInitialWhen] = useState("");
  const [duration, setDuration] = useState(String(session?.durationMin ?? 60));
  const [minWhen, setMinWhen] = useState("");
  const [error, setError] = useState<string | null>(null);
  const initialMeeting = session?.classroom?.meetingUrl ?? "";
  const initialStream = session?.classroom?.liveStream?.slug ?? "";
  const [meetingUrl, setMeetingUrl] = useState(initialMeeting);
  const [streamSlug, setStreamSlug] = useState(initialStream);
  const [streams, setStreams] = useState<MyStream[] | null>(null);
  const [streamsFailed, setStreamsFailed] = useState(false);
  const initialRecorded = session?.recorded ?? false;
  const [recorded, setRecorded] = useState(initialRecorded);
  /** Recording can only be switched before the class starts (learners agree when they join). */
  const [started, setStarted] = useState(false);
  useEffect(() => {
    setStarted(!!session && new Date(session.startsAt).getTime() <= Date.now());
  }, [session]);

  // Filled after mount: both depend on this device's clock and zone.
  const startsAt = session?.startsAt ?? null;
  useEffect(() => {
    const zone = browserZone();
    setMinWhen(utcToZonedInput(new Date(), zone));
    if (startsAt) {
      const v = utcToZonedInput(startsAt, zone);
      setWhen(v);
      setInitialWhen(v);
    }
  }, [startsAt]);

  const loadStreams = useCallback(async () => {
    setStreamsFailed(false);
    try {
      const res = await fetch("/api/user/live/mine", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { streams?: MyStream[] };
      setStreams(d.streams ?? []);
    } catch {
      setStreamsFailed(true);
    }
  }, []);
  useEffect(() => {
    void loadStreams();
  }, [loadStreams]);

  // Ended broadcasts can't be linked; the one already linked stays listed so the select shows it.
  const streamOptions = (streams ?? []).filter((x) => x.status !== "ENDED" || x.slug === initialStream);
  if (initialStream && !streamOptions.some((x) => x.slug === initialStream) && session?.classroom?.liveStream) {
    const ls = session.classroom.liveStream;
    streamOptions.unshift({ slug: ls.slug, title: ls.title, status: ls.status, category: null });
  }
  const streamLabel = (x: MyStream) => {
    const state =
      x.status === "LIVE"
        ? t("edu.class.streamLive", "live now")
        : x.status === "ENDED"
          ? t("edu.class.streamEnded", "ended")
          : t("edu.class.streamIdle", "not started");
    return x.category ? `${x.title} (${x.category.name}, ${state})` : `${x.title} (${state})`;
  };

  const durationNum = Number(duration);
  const durationOk =
    Number.isInteger(durationNum) && durationNum >= EDU_LIMITS.sessionMinMinutes && durationNum <= EDU_LIMITS.sessionMaxMinutes;
  const startDate = when ? new Date(when) : null; // a datetime-local value parses in the device's own zone
  const whenOk = !!startDate && !Number.isNaN(startDate.getTime());
  const meetingTrim = meetingUrl.trim();
  const meetingOk = meetingUrlOk(meetingTrim);
  const ready = title.trim().length >= EDU_LIMITS.sessionTitleMin && whenOk && durationOk && meetingOk;
  const key = session ? `session:${session.id}` : "addSession";
  const whenChanged = !session || when !== initialWhen;

  const save = async () => {
    if (!ready || !startDate) return;
    if (whenChanged && startDate.getTime() < Date.now()) {
      setError(t("edu.manage.inPast", "Pick a time in the future."));
      return;
    }
    setError(null);
    const base = `/api/user/education/courses/${courseId}/sessions`;
    let ok: boolean;
    if (session) {
      const body: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        durationMin: durationNum,
      };
      if (whenChanged) body.startsAt = startDate.toISOString();
      if (meetingTrim !== initialMeeting) body.meetingUrl = meetingTrim || null;
      if (streamSlug !== initialStream) body.liveStreamSlug = streamSlug || null;
      if (recorded !== initialRecorded) body.recorded = recorded;
      ok = await act(key, `${base}/${session.id}`, "PATCH", body);
    } else {
      ok = await act(key, base, "POST", {
        title: title.trim(),
        description: description.trim() || null,
        startsAt: startDate.toISOString(),
        durationMin: durationNum,
        meetingUrl: meetingTrim || null,
        liveStreamSlug: streamSlug || null,
        recorded,
      });
    }
    if (ok) onDone();
  };

  return (
    <div className={PANEL}>
      <p className="text-[13px] font-semibold">
        {session ? t("edu.manage.editClassTitle", "Edit class") : t("edu.manage.newClassTitle", "New class")}
      </p>
      <div className="mt-2 space-y-3">
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.manage.classTitle", "Class title")}</span>
          <Input
            value={title}
            maxLength={EDU_LIMITS.sessionTitleMax}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("edu.manage.classTitlePlaceholder", "Lesson 1: greetings and introductions")}
          />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={EDU_LABEL}>{t("edu.manage.classWhen", "Date and time")}</span>
            <Input
              type="datetime-local"
              value={when}
              min={whenChanged ? minWhen || undefined : undefined}
              onChange={(e) => setWhen(e.target.value)}
            />
            <span className={EDU_HINT}>{t("edu.manage.classWhenHint", "In this device's time zone.")}</span>
          </label>
          <label className="block">
            <span className={EDU_LABEL}>{t("edu.manage.classLength", "Length (minutes)")}</span>
            <Input
              type="number"
              inputMode="numeric"
              min={EDU_LIMITS.sessionMinMinutes}
              max={EDU_LIMITS.sessionMaxMinutes}
              step={5}
              value={duration}
              invalid={!durationOk}
              onChange={(e) => setDuration(e.target.value)}
            />
            <span className={EDU_HINT}>
              {t("edu.manage.classLengthHint", "Between {min} minutes and {max} hours.", {
                min: EDU_LIMITS.sessionMinMinutes,
                max: EDU_LIMITS.sessionMaxMinutes / 60,
              })}
            </span>
          </label>
        </div>
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.manage.classDescription", "What it covers (optional)")}</span>
          <Textarea
            rows={3}
            value={description}
            maxLength={EDU_LIMITS.sessionDescriptionMax}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        {/* How students join */}
        <div className="border-t border-[color:var(--color-border-soft)] pt-3">
          <p className="text-[12.5px] font-semibold">{t("edu.class.howTitle", "How students join")}</p>
          <p className="mt-0.5 text-[12px] text-[color:var(--color-text-muted)]">
            {t(
              "edu.class.howBlurb",
              "Add a video meeting link, link one of your broadcasts, or both. Students see “Join class” from 15 minutes before the start.",
            )}
          </p>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={EDU_LABEL}>{t("edu.class.meetingLabel", "Meeting link (https)")}</span>
              <Input
                type="url"
                inputMode="url"
                value={meetingUrl}
                maxLength={500}
                invalid={!meetingOk}
                onChange={(e) => setMeetingUrl(e.target.value)}
                placeholder="https://"
              />
              <span className={EDU_HINT}>
                {meetingOk
                  ? t("edu.class.meetingHint", "Zoom, Google Meet, Jitsi or similar. Only enrolled students see it.")
                  : t("edu.class.meetingHttps", "The link must start with https://.")}
              </span>
            </label>
            <label className="block">
              <span className={EDU_LABEL}>{t("edu.class.streamLabel", "Link one of my broadcasts")}</span>
              <select
                value={streamSlug}
                onChange={(e) => setStreamSlug(e.target.value)}
                disabled={streams === null && !streamsFailed}
                className={EDU_FIELD}
              >
                <option value="">{t("edu.class.streamNone", "No broadcast")}</option>
                {streamOptions.map((x) => (
                  <option key={x.slug} value={x.slug}>
                    {streamLabel(x)}
                  </option>
                ))}
              </select>
              <span className={EDU_HINT}>
                {streamsFailed ? (
                  <>
                    {t("edu.class.streamsFailed", "Couldn't load your broadcasts.")}{" "}
                    <button type="button" onClick={() => void loadStreams()} className="font-medium text-[color:var(--color-brand)] hover:underline">
                      {t("edu.retry", "Try again")}
                    </button>
                  </>
                ) : streams !== null && streamOptions.length === 0 ? (
                  t("edu.class.noStreams", "You have no broadcasts yet.")
                ) : (
                  t("edu.class.streamHint", "Students watch it live on the site.")
                )}
              </span>
            </label>
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
            <a
              href="/live/new?category=classes"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[color:var(--color-brand)] hover:underline"
            >
              {t("edu.class.setUpBroadcast", "Set up a broadcast for this class")}
            </a>
            <button
              type="button"
              onClick={() => void loadStreams()}
              className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:underline"
            >
              {t("edu.class.reloadStreams", "Refresh my broadcasts")}
            </button>
          </p>
        </div>
      </div>
      <label className="mt-3 flex items-start gap-2.5 rounded-[10px] bg-[color:var(--color-surface)] p-3 text-[13px] leading-snug">
        <input
          type="checkbox"
          checked={recorded}
          disabled={started}
          onChange={(e) => setRecorded(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
        />
        <span>
          <span className="font-medium">{t("edu.record.checkbox", "Record this class")}</span>
          <span className="mt-0.5 block text-[12px] text-[color:var(--color-text-muted)]">
            {started
              ? t("edu.record.lockedHint", "This class has started, so recording can't be switched on or off.")
              : t(
                  "edu.record.checkboxHint",
                  "Students (or a parent, for a child) agree to the recording when they join. After the class, add the recording as material for this class.",
                )}
          </span>
        </span>
      </label>
      {error && (
        <p className="mt-2 text-[12.5px] text-[color:var(--color-danger)]" role="alert">
          {error}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onDone} disabled={busy === key}>
          {t("edu.cancel", "Cancel")}
        </Button>
        <Button size="sm" loading={busy === key} disabled={!ready || (!!busy && busy !== key)} onClick={() => void save()}>
          {session ? t("edu.save", "Save changes") : t("edu.manage.addClass", "Add a class")}
        </Button>
      </div>
    </div>
  );
}

/* ── attendance ─────────────────────────────────────────────── */

interface AttendanceData {
  session: { id: string; title: string; startsAt: string };
  enrolled: number;
  attended: { enrollmentId: string; name: string; childAge: number | null; parent: { id: string; name: string } | null; joinedAt: string }[];
}

const NETWORK = "\u0000network";

/** Who pressed "Join class" for one class, out of how many are enrolled. Children show as the roster does. */
function Attendance({ courseId, sessionId, onClose }: { courseId: string; sessionId: string; onClose: () => void }) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const [data, setData] = useState<AttendanceData | null>(null);
  /** The server's sentence, "" for a generic failure, NETWORK for no answer; null when fine. */
  const [failed, setFailed] = useState<string | null>(null);
  const url = `/api/user/education/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}/attendance`;

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const res = await fetch(url, { cache: "no-store" });
      const d = (await res.json().catch(() => ({}))) as Partial<AttendanceData> & { error?: string };
      if (!res.ok || !d.attended) {
        setFailed(d?.error ?? "");
        return;
      }
      setData(d as AttendanceData);
    } catch {
      setFailed(NETWORK);
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold">
          {data
            ? t("edu.class.attendedOf", "{n} of {total} joined", { n: data.attended.length, total: data.enrolled })
            : t("edu.class.attendance", "Attendance")}
        </p>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => void load()} className="text-[12px] font-medium text-[color:var(--color-brand)] hover:underline">
            {t("edu.class.refresh", "Refresh")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-[12px] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:underline"
          >
            {t("edu.class.close", "Close")}
          </button>
        </div>
      </div>
      {failed ? (
        <p className="mt-2 text-[12.5px] text-[color:var(--color-danger)]">
          {failed === NETWORK
            ? t("edu.network", "Network error. Try again.")
            : serverText(t, failed) || t("edu.class.attendanceFailed", "Couldn't load the attendance.")}
        </p>
      ) : !data ? (
        <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)]">{t("edu.loading", "Loading…")}</p>
      ) : data.attended.length === 0 ? (
        <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)]">
          {t("edu.class.nobodyJoined", "Nobody has joined yet. Students show here when they press “Join class”.")}
        </p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {data.attended.map((a) => (
            <li key={a.enrollmentId} className="flex flex-wrap items-center gap-2.5 rounded-[10px] bg-[color:var(--color-surface)] px-2.5 py-2">
              <EduAvatar name={a.name} url={null} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{a.name}</p>
                {a.parent && (
                  <p className="text-[12px] text-[color:var(--color-text-muted)]">
                    {a.childAge !== null
                      ? t("edu.family.rosterChildAge", "Child, age {age}", { age: a.childAge })
                      : t("edu.family.rosterChild", "Child")}
                    <span aria-hidden> · </span>
                    {t("edu.family.rosterParent", "parent:")}{" "}
                    <Link href={`/u/${a.parent.id}`} className="font-medium hover:text-[color:var(--color-brand)]">
                      {a.parent.name}
                    </Link>
                  </p>
                )}
              </div>
              <span className="shrink-0 text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                {t("edu.class.joinedAt", "Joined {time}", { time: formatWhen(a.joinedAt, zone, locale, { timeOnly: true }) })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── students ───────────────────────────────────────────────── */

function Roster({
  item,
  onChanged,
  notify,
}: {
  item: EduCourseDetail;
  onChanged: () => void;
  notify: (msg: string) => void;
}) {
  const t = useT();
  const [students, setStudents] = useState<RosterStudent[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [removing, setRemoving] = useState<RosterStudent | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/api/user/education/courses/${item.id}/roster`;

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await fetch(base, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { students?: RosterStudent[] };
      setStudents(d.students ?? []);
    } catch {
      setLoadError(true);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load, item.enrollmentCount]);

  const remove = async () => {
    if (!removing || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${base}/${removing.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reason.trim() ? { reason: reason.trim() } : {}),
      });
      const d = (await res.json().catch(() => ({}))) as { students?: RosterStudent[]; error?: string };
      if (!res.ok || !d.students) {
        notify(serverText(t, d?.error) || t("edu.actionFailed", "That didn't work. Try again."));
        return;
      }
      setStudents(d.students);
      setRemoving(null);
      setReason("");
      notify(t("edu.manage.removedToast", "Removed. They've been told."));
      onChanged();
    } catch {
      notify(t("edu.network", "Network error. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const active = (students ?? []).filter((x) => x.status === "ACTIVE");
  const removed = (students ?? []).filter((x) => x.status === "REMOVED");

  return (
    <section className={`${EDU_CARD} mt-4 p-5`}>
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">
        {t("edu.manage.students", "Students")}{" "}
        {students && <span className="text-[13px] font-normal tabular-nums text-[color:var(--color-text-muted)]">({active.length})</span>}
      </h2>

      {loadError ? (
        <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">
          {t("edu.manage.rosterFailed", "Couldn't load the students.")}{" "}
          <button type="button" onClick={() => void load()} className="font-medium text-[color:var(--color-brand)] hover:underline">
            {t("edu.retry", "Try again")}
          </button>
        </p>
      ) : students === null ? (
        <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">{t("edu.loading", "Loading…")}</p>
      ) : active.length === 0 ? (
        <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">
          {t("edu.manage.noStudents", "Nobody has enrolled yet. You'll get a notification when someone does.")}
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {active.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
              <EduAvatar name={x.name} url={x.parent ? null : x.avatarUrl} size="sm" />
              <div className="min-w-0 flex-1">
                {x.parent ? (
                  <>
                    <p className="block truncate text-[13.5px] font-semibold">{x.name}</p>
                    <p className="text-[12px] text-[color:var(--color-text-muted)]">
                      {x.childAge !== null
                        ? t("edu.family.rosterChildAge", "Child, age {age}", { age: x.childAge })
                        : t("edu.family.rosterChild", "Child")}
                      <span aria-hidden> · </span>
                      {t("edu.family.rosterParent", "parent:")}{" "}
                      <Link href={`/u/${x.parent.id}`} className="font-medium hover:text-[color:var(--color-brand)]">
                        {x.parent.name}
                      </Link>
                    </p>
                  </>
                ) : (
                  <Link href={`/u/${x.studentId}`} className="block truncate text-[13.5px] font-semibold hover:text-[color:var(--color-brand)]">
                    {x.name}
                  </Link>
                )}
                <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                  {t("edu.manage.enrolledAgo", "Enrolled {when}", { when: timeAgo(t, x.enrolledAt) })}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {x.parent ? (
                  <Link href={`/messages/${x.parent.id}`} className={EDU_LINK_BTN}>
                    {t("edu.family.messageParent", "Message parent")}
                  </Link>
                ) : (
                  <Link href={`/messages/${x.studentId}`} className={EDU_LINK_BTN}>
                    {t("edu.manage.message", "Message")}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRemoving(x);
                    setReason("");
                  }}
                  className={`${EDU_LINK_BTN} hover:border-[color:var(--color-danger)] hover:text-[color:var(--color-danger)]`}
                >
                  {t("edu.manage.remove", "Remove")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {removing && (
        <div className={PANEL}>
          <p className="text-[13px] font-medium">
            {t("edu.manage.removeTitle", "Remove {name} from this course?", { name: removing.name })}
          </p>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
            {removing.parent
              ? t("edu.family.removeChildBlurb", "Their parent gets a notification and can't enrol them again.")
              : t("edu.manage.removeBlurb", "They get a notification and can't enrol again.")}
          </p>
          <Textarea
            className="mt-2"
            rows={2}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              removing.parent
                ? t("edu.family.removeReasonParent", "Reason (optional, sent to the parent)")
                : t("edu.manage.removeReasonPlaceholder", "Reason (optional, sent to them)")
            }
            aria-label={t("edu.manage.cancelReason", "Reason")}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setRemoving(null)} disabled={busy}>
              {t("edu.cancel", "Cancel")}
            </Button>
            <Button variant="danger" size="sm" loading={busy} onClick={() => void remove()}>
              {t("edu.manage.remove", "Remove")}
            </Button>
          </div>
        </div>
      )}

      {removed.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[12.5px] text-[color:var(--color-text-subtle)]">
            {t("edu.manage.nRemoved", "{n} removed", { n: removed.length })}
          </summary>
          <ul className="mt-2 space-y-1.5">
            {removed.map((x) => (
              <li key={x.id} className="text-[12.5px] text-[color:var(--color-text-muted)]">
                <span className="font-medium">{x.name}</span>
                {x.parent && (
                  <span>
                    {" "}
                    ({t("edu.family.rosterParent", "parent:")} {x.parent.name})
                  </span>
                )}
                {x.removedReason && <span> · {x.removedReason}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
