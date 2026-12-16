"use client";

/**
 * /education/courses/[slug]/classes/[sessionId]: one class (part 9).
 *
 *  • the class itself, in the viewer's time, with "Join class" (which
 *    asks for consent first when the class is recorded);
 *  • the recording(s), once the teacher adds them;
 *  • the class chat with questions. Learners post while the class is on
 *    (15 minutes either side); the teacher any time. A parent with
 *    children picks who is speaking ("Mia (Sam's child)"). Polled every
 *    4 seconds while the tab is visible: there is no socket;
 *  • the teacher: close or reopen the chat, hide a message, mark a
 *    question answered, and who joined (with their recording consent);
 *  • the live classroom (./edu-classroom-live): a heartbeat every 20
 *    seconds; learners see how many are in class and raise a hand; the
 *    teacher sees who is in class (raised hands first), lowers hands,
 *    mutes in the chat, removes from the class and lets back in. A
 *    removed learner's page closes on the next heartbeat.
 *
 * The two-way video room (LiveKit) is pending a server; until then the
 * class happens in the linked broadcast or meeting.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ClassMessageDto, getClassroom } from "@/lib/classroom";
import type { CourseSessionDto } from "@/lib/courses";
import { Button } from "@/components/ui/button";
import { ClassMessageReport } from "./class-group-report";
import { useToast } from "./confession-parts";
import { useLocale, useT } from "./locale-context";
import {
  EDU_CARD,
  EDU_PRIMARY_LINK,
  EDU_SECTION_LABEL,
  EduAvatar,
  EduBack,
  EduEmpty,
  JoinClass,
  SessionRow,
  formatWhen,
  useViewerZone,
} from "./edu-parts";
import { RecordedBadge, eduFetch } from "./edu-extra-parts";
import { AddToCalendar } from "./edu-calendar";
import { ClassLearnerBar, ClassParticipantsPanel, RemovedFromClass, useClassPresence } from "./edu-classroom-live";

type Room = Awaited<ReturnType<typeof getClassroom>>;
type Messages = { chatClosed: boolean; items: ClassMessageDto[] };

const POLL_MS = 4000;
const BODY_MAX = 1000;

/** For someone who isn't the teacher or enrolled. */
export function EduMembersOnly({ slug, what }: { slug: string; what: "class" | "assignments" }) {
  const t = useT();
  const courseHref = `/education/courses/${encodeURIComponent(slug)}`;
  return (
    <>
      <EduBack href={courseHref}>{t("edu.materials.back", "← Back to the course")}</EduBack>
      <EduEmpty
        title={what === "class" ? t("edu.classroom.pageTitle", "Class") : t("edu.assign.pageTitle", "Assignments and quizzes")}
        blurb={
          what === "class"
            ? t("edu.classroom.denied", "The class page is for the course's teacher and enrolled students.")
            : t("edu.assign.denied", "Assignments are for the course's teacher and enrolled students.")
        }
      >
        <Link href={courseHref} className={EDU_PRIMARY_LINK}>
          {t("edu.materials.toCourse", "Go to the course")}
        </Link>
      </EduEmpty>
    </>
  );
}

export function EduClassroomClient({ initial, initialMessages }: { initial: Room; initialMessages: Messages }) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const [toast, notify] = useToast();
  const [room, setRoom] = useState<Room>(initial);
  const [msgs, setMsgs] = useState<Messages>(initialMessages);
  const [body, setBody] = useState("");
  const [asQuestion, setAsQuestion] = useState(false);
  const [onlyQuestions, setOnlyQuestions] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isTeacher = room.role === "teacher";
  const learners = room.learners;
  const [speaker, setSpeaker] = useState<string>(learners[0]?.key ?? "self");
  const s = room.session;
  const base = `/api/user/education/courses/${encodeURIComponent(room.course.id)}/sessions/${encodeURIComponent(s.id)}`;
  const courseHref = `/education/courses/${encodeURIComponent(room.course.slug)}`;
  const listRef = useRef<HTMLUListElement>(null);
  const stick = useRef(true);
  const [presence, setPresence, beat] = useClassPresence(base, initial.presence);
  // Removed from this class by the teacher: the page closes, and the chat stops polling.
  const removed = !isTeacher && presence.removed;

  // The class as a row with "Join class": the same parts as the course page.
  const asSession: CourseSessionDto = {
    id: s.id,
    title: s.title,
    description: s.description,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    durationMin: s.durationMin,
    status: s.status as CourseSessionDto["status"],
    cancelledReason: null,
    recorded: s.recorded,
    classroom: { liveStream: s.liveStream, meetingUrl: s.meetingUrl, joinOpen: s.isOn },
  };

  const refresh = useCallback(async () => {
    const r = await eduFetch<Messages>(t, `${base}/messages`);
    if (r.ok && r.data) setMsgs(r.data);
  }, [base, t]);

  const refreshRoom = useCallback(async () => {
    const r = await eduFetch<Room>(t, `${base}/classroom`);
    if (r.ok && r.data) {
      setRoom(r.data);
      setPresence(r.data.presence);
    }
  }, [base, t, setPresence]);

  // Poll while the tab is visible; catch up at once when it comes back.
  useEffect(() => {
    if (removed) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) return;
      timer = setInterval(() => void refresh(), POLL_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onVis = () => {
      if (document.visibilityState === "visible") {
        void refresh();
        start();
      } else stop();
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh, removed]);

  // The teacher's attendance and the "class is on" state change slowly: every 30 seconds.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refreshRoom();
    }, 30_000);
    return () => clearInterval(id);
  }, [refreshRoom]);

  // Keep the newest message in view, unless the reader scrolled up.
  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs.items.length]);

  // The learner speaking now was muted or removed by the teacher (the presence heartbeat says so).
  const speakerState = isTeacher ? null : (presence.mine.find((m) => m.key === speaker) ?? null);
  const speakerBlocked = !!speakerState && (speakerState.muted || speakerState.removed);
  // A parent whose child was muted speaks for someone who still can.
  useEffect(() => {
    if (!speakerBlocked) return;
    const other = presence.mine.find((m) => !m.muted && !m.removed);
    if (other) setSpeaker(other.key);
  }, [speakerBlocked, presence.mine]);
  const canPost = !msgs.chatClosed && s.status !== "CANCELLED" && (isTeacher || room.canPost) && !speakerBlocked;

  const send = async () => {
    const text = body.trim();
    if (!text || busy) return;
    setBusy("send");
    setError(null);
    const r = await eduFetch<Messages>(t, `${base}/messages`, {
      body: { body: text, kind: asQuestion && !isTeacher ? "QUESTION" : "CHAT", ...(isTeacher ? {} : { learner: speaker }) },
    });
    setBusy(null);
    if (!r.ok || !r.data) {
      setError(r.error);
      if (r.status === 403) {
        void refreshRoom();
        void beat();
      }
      return;
    }
    stick.current = true;
    setMsgs(r.data);
    setBody("");
    setAsQuestion(false);
  };

  const moderate = async (action: "close" | "open" | "hide" | "show" | "answered" | "unanswered", messageId?: string) => {
    setBusy(`${action}:${messageId ?? ""}`);
    const r = await eduFetch<Messages>(t, `${base}/moderate`, { body: { action, ...(messageId ? { messageId } : {}) } });
    setBusy(null);
    if (!r.ok || !r.data) return notify(r.error ?? "");
    setMsgs(r.data);
  };

  const openRecording = async (rec: Room["recordings"][number]) => {
    if (rec.kind === "LINK" && rec.url) {
      window.open(rec.url, "_blank", "noopener,noreferrer");
      return;
    }
    setBusy(`rec:${rec.id}`);
    const r = await eduFetch<{ url: string }>(
      t,
      `/api/user/education/courses/${encodeURIComponent(room.course.id)}/materials/${encodeURIComponent(rec.id)}/link`,
      { method: "POST" },
    );
    setBusy(null);
    if (!r.ok || !r.data) return notify(r.error ?? "");
    window.open(r.data.url, "_blank", "noopener,noreferrer");
  };

  const questions = msgs.items.filter((m) => m.kind === "QUESTION");
  const openQuestions = questions.filter((m) => !m.answered && !m.hidden).length;
  const shown = onlyQuestions ? questions : msgs.items;
  const joinLearners = learners.map((l) => ({ key: l.key, label: l.isChild ? l.name : t("edu.family.you", "You") }));

  if (removed) {
    return (
      <>
        <EduBack href={courseHref}>{t("edu.classroom.back", "← {course}", { course: room.course.title })}</EduBack>
        <RemovedFromClass presence={presence} courseHref={courseHref} />
      </>
    );
  }

  return (
    <>
      <EduBack href={courseHref}>{t("edu.classroom.back", "← {course}", { course: room.course.title })}</EduBack>

      <header className="mb-4">
        <p className={EDU_SECTION_LABEL}>{room.course.title}</p>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[22px] font-semibold tracking-[-0.02em]">
          <span className="min-w-0 break-words">{s.title}</span>
          {s.recorded && <RecordedBadge />}
        </h1>
        {room.teacher && (
          <p className="mt-1.5 flex items-center gap-2 text-[13px] text-[color:var(--color-text-muted)]">
            <EduAvatar name={room.teacher.name} url={room.teacher.avatarUrl} size="sm" />
            {t("edu.classroom.with", "With {name}", { name: room.teacher.name })}
          </p>
        )}
        {s.status === "SCHEDULED" && <div className="mt-2.5"><AddToCalendar courseId={room.course.id} sessionId={s.id} /></div>}
      </header>

      <ul className="mb-4">
        <SessionRow
          session={asSession}
          teacherView={isTeacher}
          footer={
            <JoinClass courseId={room.course.id} session={asSession} learners={joinLearners} isTeacher={isTeacher} notify={notify} />
          }
        />
      </ul>

      {!isTeacher && <ClassLearnerBar base={base} presence={presence} setPresence={setPresence} notify={notify} />}

      {s.recorded && !isTeacher && (
        <p className="mb-4 rounded-[12px] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[color:var(--color-warning-ink)]">
          {t(
            "edu.classroom.recordedNote",
            "The teacher records this class. You'll be asked to agree when you join; the recording is only for the teacher and the course's students.",
          )}
        </p>
      )}

      {/* Recordings */}
      {(room.recordings.length > 0 || !!room.broadcastRecording || (isTeacher && s.recorded)) && (
        <section className={`${EDU_CARD} mb-4 p-4`}>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{t("edu.classroom.recordings", "Recording")}</h2>
          {/* The broadcast's own recording, once the lesson has ended. */}
          {room.broadcastRecording && !room.broadcastRecording.available && (
            <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">{room.broadcastRecording.reason}</p>
          )}
          {room.broadcastRecording?.available && (
            <ul className="mt-2 space-y-1.5">
              {room.broadcastRecording.segments.map((seg, i, all) => (
                <li key={seg.start}>
                  <a
                    href={seg.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] px-3 py-2.5 text-left transition-colors hover:border-[color:var(--color-brand)]"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden>
                        <path d="M7 5.5v9l7.5-4.5L7 5.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className="min-w-0 flex-1 break-words text-[13.5px] font-semibold">
                      {all.length > 1
                        ? t("edu.classroom.broadcastPart", "Lesson recording, part {n}", { n: i + 1 })
                        : t("edu.classroom.broadcastRecording", "Lesson recording")}
                      <span className="block text-[12px] font-normal text-[color:var(--color-text-muted)]">
                        {t("edu.classroom.minutes", "{n} min", { n: Math.max(1, Math.round(seg.durationSec / 60)) })}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] font-medium text-[color:var(--color-brand)]">
                      {t("edu.classroom.watch", "Watch")}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {room.recordings.length === 0 && (!isTeacher || room.broadcastRecording?.available) ? null : room.recordings.length === 0 ? (
            <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
              {t("edu.classroom.addRecordingHint", "After the class, add the recording as learning material for this class and mark it as the recording.")}{" "}
              <Link href={`${courseHref}/materials`} className="font-semibold text-[color:var(--color-brand)] hover:underline">
                {t("edu.classroom.toMaterials", "Learning material")}
              </Link>
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {room.recordings.map((rec) => (
                <li key={rec.id}>
                  <button
                    type="button"
                    disabled={busy === `rec:${rec.id}`}
                    onClick={() => void openRecording(rec)}
                    className="flex w-full items-center gap-3 rounded-[12px] border border-[color:var(--color-border-soft)] px-3 py-2.5 text-left transition-colors hover:border-[color:var(--color-brand)] disabled:opacity-60"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden>
                        <path d="M7 5.5v9l7.5-4.5L7 5.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className="min-w-0 flex-1 break-words text-[13.5px] font-semibold">{rec.title}</span>
                    <span className="shrink-0 text-[12px] font-medium text-[color:var(--color-brand)]">
                      {t("edu.classroom.watch", "Watch")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Chat and questions */}
      <section className={`${EDU_CARD} mb-4 overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--color-border-soft)] px-4 py-3">
          <h2 className="mr-auto text-[15px] font-semibold tracking-[-0.01em]">{t("edu.classroom.chat", "Class chat")}</h2>
          <div role="group" aria-label={t("edu.classroom.showLabel", "Show")} className="flex gap-1">
            <button
              type="button"
              aria-pressed={!onlyQuestions}
              onClick={() => setOnlyQuestions(false)}
              className={tab(!onlyQuestions)}
            >
              {t("edu.classroom.all", "All")}
            </button>
            <button type="button" aria-pressed={onlyQuestions} onClick={() => setOnlyQuestions(true)} className={tab(onlyQuestions)}>
              {t("edu.classroom.questions", "Questions")}
              {openQuestions > 0 && (
                <span className="ml-1 rounded-full bg-[color:var(--color-brand)] px-1.5 text-[10.5px] tabular-nums text-[color:var(--color-on-brand)]">
                  {openQuestions}
                </span>
              )}
            </button>
          </div>
          {isTeacher && (
            <Button
              variant="secondary"
              size="sm"
              loading={busy === "close:" || busy === "open:"}
              onClick={() => void moderate(msgs.chatClosed ? "open" : "close")}
            >
              {msgs.chatClosed ? t("edu.classroom.reopen", "Reopen chat") : t("edu.classroom.close", "Close chat")}
            </Button>
          )}
        </div>

        {msgs.chatClosed && (
          <p className="bg-[color:var(--color-warning-soft)] px-4 py-2 text-[12.5px] text-[color:var(--color-warning-ink)]">
            {isTeacher
              ? t("edu.classroom.closedTeacher", "The chat is closed. Students can read it but not post.")
              : t("edu.classroom.closed", "The teacher has closed the chat.")}
          </p>
        )}

        <ul
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          }}
          aria-live="polite"
          className="max-h-[460px] min-h-[160px] space-y-2 overflow-y-auto px-4 py-3"
        >
          {shown.length === 0 ? (
            <li className="py-8 text-center text-[13px] text-[color:var(--color-text-muted)]">
              {onlyQuestions
                ? t("edu.classroom.noQuestions", "No questions yet.")
                : t("edu.classroom.empty", "No messages yet. Say hello when the class starts.")}
            </li>
          ) : (
            shown.map((m) => (
              <li
                key={m.id}
                className={
                  "rounded-[12px] px-3 py-2 " +
                  (m.hidden
                    ? "border border-dashed border-[color:var(--color-border)] opacity-60"
                    : m.kind === "QUESTION"
                      ? "border border-[color:var(--color-brand-soft)] bg-[color:var(--color-brand-tint)]"
                      : m.isTeacher
                        ? "bg-[color:var(--color-success-soft)]"
                        : "bg-[color:var(--color-surface-muted)]")
                }
              >
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                  <span className="min-w-0 break-words font-semibold text-[color:var(--color-text)]">{m.authorName}</span>
                  {m.isTeacher && <Tag tone="success">{t("edu.classroom.teacher", "Teacher")}</Tag>}
                  {m.kind === "QUESTION" && <Tag tone="brand">{t("edu.classroom.question", "Question")}</Tag>}
                  {m.answered && <Tag tone="success">{t("edu.classroom.answered", "Answered")}</Tag>}
                  {m.hidden && <Tag tone="muted">{t("edu.classroom.hidden", "Hidden")}</Tag>}
                  <time dateTime={m.createdAt} className="ml-auto tabular-nums text-[11px] text-[color:var(--color-text-subtle)]">
                    {formatWhen(m.createdAt, zone, locale, { timeOnly: true })}
                  </time>
                  {!m.mine && !m.hidden && <ClassMessageReport id={m.id} author={m.authorName} body={m.body} />}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{m.body}</p>
                {isTeacher && (
                  <div className="mt-1 flex flex-wrap gap-3 text-[12px] font-semibold">
                    {m.kind === "QUESTION" && (
                      <button
                        type="button"
                        className="text-[color:var(--color-brand)] hover:underline disabled:opacity-50"
                        disabled={!!busy}
                        onClick={() => void moderate(m.answered ? "unanswered" : "answered", m.id)}
                      >
                        {m.answered ? t("edu.classroom.markOpen", "Mark not answered") : t("edu.classroom.markAnswered", "Mark answered")}
                      </button>
                    )}
                    {!m.isTeacher && (
                      <button
                        type="button"
                        className="text-[color:var(--color-text-muted)] hover:underline disabled:opacity-50"
                        disabled={!!busy}
                        onClick={() => void moderate(m.hidden ? "show" : "hide", m.id)}
                      >
                        {m.hidden ? t("edu.classroom.show", "Show again") : t("edu.classroom.hide", "Hide")}
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))
          )}
        </ul>

        <div className="border-t border-[color:var(--color-border-soft)] px-4 py-3">
          {canPost ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
              className="space-y-2"
            >
              {!isTeacher && learners.length > 1 && (
                <label className="flex flex-wrap items-center gap-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                  {t("edu.classroom.speakingAs", "Speaking for")}
                  <select
                    value={speaker}
                    onChange={(e) => setSpeaker(e.target.value)}
                    className="h-8 rounded-[8px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-2 text-[13px]"
                  >
                    {learners.map((l) => (
                      <option key={l.key} value={l.key}>
                        {l.isChild ? l.name : t("edu.family.you", "You")}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label htmlFor="class-msg" className="sr-only">
                {t("edu.classroom.messageLabel", "Message")}
              </label>
              <textarea
                id="class-msg"
                rows={2}
                maxLength={BODY_MAX}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder={
                  asQuestion
                    ? t("edu.classroom.askPlaceholder", "Ask the teacher a question…")
                    : t("edu.classroom.placeholder", "Write to the class…")
                }
                className="w-full resize-none rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[14px] outline-none focus:border-[color:var(--color-brand)]"
              />
              <div className="flex flex-wrap items-center gap-2">
                {!isTeacher && (
                  <label className="mr-auto flex items-center gap-2 text-[12.5px] text-[color:var(--color-text-muted)]">
                    <input
                      type="checkbox"
                      checked={asQuestion}
                      onChange={(e) => setAsQuestion(e.target.checked)}
                      className="h-4 w-4 accent-[color:var(--color-brand)]"
                    />
                    {t("edu.classroom.asQuestion", "Ask as a question")}
                  </label>
                )}
                <Button type="submit" size="sm" className="ml-auto" loading={busy === "send"} disabled={!body.trim()}>
                  {asQuestion ? t("edu.classroom.ask", "Ask") : t("edu.classroom.send", "Send")}
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
              {s.status === "CANCELLED"
                ? t("edu.session.cancelled", "Cancelled")
                : speakerBlocked && speakerState
                  ? speakerState.removed
                    ? t("edu.live.cantPostRemoved", "The teacher removed {name} from this class, so the chat is closed for them.", {
                        name: speakerState.isChild ? speakerState.name : t("edu.family.you", "You"),
                      })
                    : speakerState.isChild
                      ? t("edu.live.mutedChild", "The teacher has muted {name} in this class's chat.", { name: speakerState.name })
                      : t("edu.live.mutedSelf", "The teacher has muted you in this class's chat. You can still read it.")
                  : msgs.chatClosed
                  ? t("edu.classroom.closed", "The teacher has closed the chat.")
                  : t("edu.classroom.notOpen", "The chat opens 15 minutes before the class (at {time}) and closes 15 minutes after it.", {
                      time: formatWhen(s.opensAt, zone, locale),
                    })}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-[12.5px] text-[color:var(--color-danger-ink)]">
              {error}
            </p>
          )}
        </div>
      </section>

      {/* Who is in class (the teacher): raised hands first, with the controls */}
      {isTeacher && room.attendance && (
        <ClassParticipantsPanel
          base={base}
          presence={presence}
          setPresence={setPresence}
          enrolled={room.attendance.enrolled}
          recorded={s.recorded}
          notify={notify}
        />
      )}

      {toast}
    </>
  );
}

function tab(on: boolean): string {
  return (
    "inline-flex h-8 items-center rounded-full px-3 text-[12.5px] font-medium transition-colors " +
    (on
      ? "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
      : "text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

function Tag({ tone, children }: { tone: "brand" | "success" | "muted"; children: React.ReactNode }) {
  const cls =
    tone === "brand"
      ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
      : tone === "success"
        ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
        : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]";
  return <span className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-px text-[10.5px] font-semibold ${cls}`}>{children}</span>;
}
