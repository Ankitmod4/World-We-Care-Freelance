"use client";

/**
 * /education/courses/[slug]/assignments (part 8).
 *
 * LEARNERS (and a parent, for each enrolled child): every assignment and
 * quiz, with one row per learner on the account.
 *   • A quiz is answered once and marked at once; afterwards it shows the
 *     score and, per question, the choice made and the right answer.
 *   • Written work: an answer and/or a file. It can be handed in again
 *     until the teacher marks it; then it shows the mark and feedback.
 *
 * THE TEACHER: set an assignment or a quiz (with a question builder),
 * edit or delete it, and open the work handed in: every enrolled learner
 * with their answer and file, and a form to mark it.
 */

import { useState } from "react";
import Link from "next/link";
import type { AssignmentDto, AssignmentsResult, SubmissionDto } from "@/lib/course-assignments";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./confession-parts";
import { useLocale, useT } from "./locale-context";
import { EDU_CARD, EDU_FIELD, EDU_HINT, EDU_LABEL, EDU_SECTION_LABEL, EduBack, EduEmpty, formatWhen, useViewerZone } from "./edu-parts";
import { SkeletonLines, eduFetch } from "./edu-extra-parts";

type Assignment = AssignmentDto;
type Limits = AssignmentsResult["limits"];
type SessionRef = { id: string; title: string; startsAt: string };
type Submissions = {
  assignment: Assignment;
  learners: { enrollmentId: string; name: string; childAge: number | null; parent: { id: string; name: string } | null; submission: SubmissionDto | null }[];
};

const TEXTAREA =
  "w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[14px] leading-relaxed outline-none focus:border-[color:var(--color-brand)]";
const PILL = "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold";

/** An ISO time as a datetime-local value, in the viewer's own clock. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function EduAssignmentsClient({ initial, sessions }: { initial: AssignmentsResult; sessions: SessionRef[] }) {
  const t = useT();
  const [toast, notify] = useToast();
  const [items, setItems] = useState<Assignment[]>(initial.items);
  const [creating, setCreating] = useState<"ASSIGNMENT" | "QUIZ" | null>(null);
  const { course, role, limits } = initial;
  const isTeacher = role === "teacher";
  const courseHref = `/education/courses/${encodeURIComponent(course.slug)}`;
  const base = `/api/user/education/courses/${encodeURIComponent(course.id)}/assignments`;

  const replace = (a: Assignment) => setItems((list) => list.map((x) => (x.id === a.id ? a : x)));

  return (
    <>
      <EduBack href={courseHref}>{t("edu.materials.back", "← Back to the course")}</EduBack>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={EDU_SECTION_LABEL}>{course.title}</p>
          <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.02em]">{t("edu.assign.pageTitle", "Assignments and quizzes")}</h1>
          <p className="mt-0.5 max-w-[62ch] text-[13.5px] text-[color:var(--color-text-muted)]">
            {isTeacher
              ? t("edu.assign.teacherIntro", "Set written work and quizzes. Students are told, and you mark what they hand in.")
              : t("edu.assign.learnerIntro", "Work your teacher has set. Quizzes are marked at once; written work is marked by the teacher.")}
          </p>
        </div>
        {isTeacher && !creating && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setCreating("ASSIGNMENT")}>
              {t("edu.assign.newAssignment", "New assignment")}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setCreating("QUIZ")}>
              {t("edu.assign.newQuiz", "New quiz")}
            </Button>
          </div>
        )}
      </header>

      {isTeacher && creating && (
        <AssignmentForm
          kind={creating}
          limits={limits}
          sessions={sessions}
          onCancel={() => setCreating(null)}
          onSave={async (body) => {
            const r = await eduFetch<{ item: Assignment }>(t, base, { body });
            if (!r.ok || !r.data) return r.error;
            setItems((list) => [r.data!.item, ...list]);
            setCreating(null);
            notify(t("edu.assign.created", "Set. Enrolled students have been told."));
            return null;
          }}
        />
      )}

      {items.length === 0 ? (
        <EduEmpty
          title={t("edu.assign.empty", "No assignments yet")}
          blurb={
            isTeacher
              ? t("edu.assign.emptyTeacher", "Set an assignment or a quiz for your students.")
              : t("edu.assign.emptyLearner", "When the teacher sets work, it appears here and you're told.")
          }
        />
      ) : (
        <ul className="space-y-4">
          {items.map((a) =>
            isTeacher ? (
              <TeacherAssignment
                key={a.id}
                a={a}
                courseId={course.id}
                base={base}
                limits={limits}
                sessions={sessions}
                onChange={replace}
                onDelete={() => setItems((list) => list.filter((x) => x.id !== a.id))}
                notify={notify}
              />
            ) : (
              <LearnerAssignment key={a.id} a={a} courseId={course.id} base={base} limits={limits} onChange={replace} notify={notify} />
            ),
          )}
        </ul>
      )}
      {toast}
    </>
  );
}

/* ── the heading every assignment card shares ─────────────────── */

function AssignmentHead({ a }: { a: Assignment }) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const overdue = !!a.dueAt && new Date(a.dueAt).getTime() < Date.now();
  return (
    <div>
      <p className="flex flex-wrap items-center gap-1.5">
        <span className={`${PILL} ${a.kind === "QUIZ" ? "bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent-ink)]" : "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"}`}>
          {a.kind === "QUIZ" ? t("edu.assign.quiz", "Quiz") : t("edu.assign.assignment", "Assignment")}
        </span>
        {a.dueAt && (
          <span
            className={`${PILL} ${overdue ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]" : "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]"}`}
          >
            {t("edu.assign.due", "Due {when}", { when: formatWhen(a.dueAt, zone, locale) })}
          </span>
        )}
        {a.maxPoints !== null && (
          <span className={`${PILL} bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]`}>
            {a.kind === "QUIZ"
              ? t("edu.assign.nQuestions", "{n} questions", { n: a.maxPoints })
              : t("edu.assign.points", "{n} points", { n: a.maxPoints })}
          </span>
        )}
      </p>
      <h2 className="mt-1.5 break-words text-[16px] font-semibold tracking-[-0.01em]">{a.title}</h2>
      {a.session && (
        <p className="mt-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
          {t("edu.assign.forClass", "For the class: {title}", { title: a.session.title })}
        </p>
      )}
      {a.instructions && (
        <p className="mt-2 whitespace-pre-wrap break-words text-[14px] leading-relaxed">{a.instructions}</p>
      )}
    </div>
  );
}

function Late() {
  const t = useT();
  return (
    <span className={`${PILL} bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]`}>
      {t("edu.assign.late", "Late")}
    </span>
  );
}

function bytesLabel(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Opens a handed-in file through a five-minute link. */
function useOpenFile(courseId: string, notify: (m: string) => void) {
  const t = useT();
  const [opening, setOpening] = useState<string | null>(null);
  const open = async (submissionId: string) => {
    setOpening(submissionId);
    const r = await eduFetch<{ url: string }>(
      t,
      `/api/user/education/courses/${encodeURIComponent(courseId)}/submissions/${encodeURIComponent(submissionId)}/link`,
      { method: "POST" },
    );
    setOpening(null);
    if (!r.ok || !r.data) return notify(r.error ?? "");
    window.open(r.data.url, "_blank", "noopener,noreferrer");
  };
  return { open, opening };
}

function FileLine({ s, courseId, notify }: { s: SubmissionDto; courseId: string; notify: (m: string) => void }) {
  const t = useT();
  const { open, opening } = useOpenFile(courseId, notify);
  if (!s.file) return null;
  return (
    <button
      type="button"
      onClick={() => void open(s.id)}
      disabled={opening === s.id}
      className="mt-1.5 inline-flex max-w-full items-center gap-2 rounded-[10px] border border-[color:var(--color-border)] px-3 py-1.5 text-left text-[12.5px] transition-colors hover:border-[color:var(--color-brand)] disabled:opacity-60"
    >
      <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0">
        <path d="M5.5 2.5h6l3.5 3.5v11.5h-9.5v-15z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M11.5 2.5V6H15" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      <span className="min-w-0 break-all font-medium">{s.file.name}</span>
      <span className="shrink-0 text-[11.5px] text-[color:var(--color-text-subtle)]">{bytesLabel(s.file.bytes)}</span>
      <span className="shrink-0 font-semibold text-[color:var(--color-brand)]">{t("edu.assign.openFile", "Open")}</span>
    </button>
  );
}

/* ── learners ─────────────────────────────────────────────────── */

function LearnerAssignment({
  a,
  courseId,
  base,
  limits,
  onChange,
  notify,
}: {
  a: Assignment;
  courseId: string;
  base: string;
  limits: Limits;
  onChange: (a: Assignment) => void;
  notify: (m: string) => void;
}) {
  const t = useT();
  const rows = a.mine ?? [];
  return (
    <li className={`${EDU_CARD} p-4 sm:p-5`}>
      <AssignmentHead a={a} />
      <div className="mt-3 space-y-3">
        {rows.map((row) => (
          <div key={row.learnerKey} className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
            {rows.length > 1 && (
              <p className="mb-2 text-[12.5px] font-semibold">
                {row.learnerKey === "self" ? t("edu.family.you", "You") : row.learnerName}
              </p>
            )}
            {a.kind === "QUIZ" ? (
              <QuizRow a={a} row={row} base={base} onChange={onChange} />
            ) : (
              <WorkRow a={a} row={row} base={base} limits={limits} courseId={courseId} onChange={onChange} notify={notify} />
            )}
          </div>
        ))}
      </div>
    </li>
  );
}

type MineRow = NonNullable<Assignment["mine"]>[number];

function QuizRow({ a, row, base, onChange }: { a: Assignment; row: MineRow; base: string; onChange: (a: Assignment) => void }) {
  const t = useT();
  const qs = a.questions ?? [];
  const [answers, setAnswers] = useState<(number | null)[]>(qs.map(() => null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sub = row.submission;

  if (sub) {
    const chosen = sub.answers ?? [];
    // The right answers come only once every learner you answer for has
    // handed in, so a parent can't read them off a child's result first.
    const revealed = qs.every((q) => typeof q.answer === "number");
    return (
      <div>
        <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
          {t("edu.assign.score", "Score: {s} of {n}", { s: sub.score ?? 0, n: qs.length })}
          {sub.late && <Late />}
        </p>
        <ol className="mt-2 space-y-2.5">
          {qs.map((q, i) => (
            <li key={i} className="text-[13.5px]">
              <p className="font-medium break-words">
                {i + 1}. {q.question}
              </p>
              <ul className="mt-1 space-y-1">
                {q.options.map((o, j) => {
                  const mine = chosen[i] === j;
                  const right = revealed && q.answer === j;
                  return (
                    <li
                      key={j}
                      className={
                        "flex items-start gap-2 rounded-[8px] px-2 py-1 text-[13px] " +
                        (right
                          ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
                          : mine
                            ? revealed
                              ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
                              : "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
                            : "text-[color:var(--color-text-muted)]")
                      }
                    >
                      <span className="min-w-0 flex-1 break-words">{o}</span>
                      {mine && <span className="shrink-0 text-[11px] font-semibold">{t("edu.assign.yourAnswer", "Your answer")}</span>}
                      {right && !mine && <span className="shrink-0 text-[11px] font-semibold">{t("edu.assign.rightAnswer", "Right answer")}</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
        {!revealed && (
          <p className={`${EDU_HINT} mt-2`}>
            {t("edu.assign.answersLater", "The right answers show once everyone you answer for has handed in.")}
          </p>
        )}
      </div>
    );
  }

  const submit = async () => {
    if (answers.some((x) => x === null)) return setError(t("edu.assign.answerAll", "Answer every question."));
    setBusy(true);
    setError(null);
    const r = await eduFetch<{ item: Assignment }>(t, `${base}/${encodeURIComponent(a.id)}/submit`, {
      body: { learner: row.learnerKey, answers },
    });
    setBusy(false);
    if (!r.ok || !r.data) return setError(r.error);
    onChange(r.data.item);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <ol className="space-y-3">
        {qs.map((q, i) => (
          <li key={i}>
            <fieldset>
              <legend className="break-words text-[13.5px] font-medium">
                {i + 1}. {q.question}
              </legend>
              <div className="mt-1.5 space-y-1">
                {q.options.map((o, j) => (
                  <label
                    key={j}
                    className={
                      "flex cursor-pointer items-start gap-2 rounded-[10px] border px-3 py-2 text-[13.5px] transition-colors " +
                      (answers[i] === j
                        ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)]"
                        : "border-[color:var(--color-border-soft)] hover:border-[color:var(--color-border)]")
                    }
                  >
                    <input
                      type="radio"
                      name={`${a.id}-${row.learnerKey}-${i}`}
                      checked={answers[i] === j}
                      onChange={() => setAnswers((list) => list.map((x, k) => (k === i ? j : x)))}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
                    />
                    <span className="min-w-0 break-words">{o}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[12px] text-[color:var(--color-text-subtle)]">
        {t("edu.assign.quizOnce", "You can answer a quiz once. It's marked straight away.")}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-[12.5px] text-[color:var(--color-danger-ink)]">
          {error}
        </p>
      )}
      <div className="mt-3 flex justify-end">
        <Button type="submit" size="sm" loading={busy}>
          {t("edu.assign.submitQuiz", "Hand in answers")}
        </Button>
      </div>
    </form>
  );
}

function WorkRow({
  a,
  row,
  base,
  limits,
  courseId,
  onChange,
  notify,
}: {
  a: Assignment;
  row: MineRow;
  base: string;
  limits: Limits;
  courseId: string;
  onChange: (a: Assignment) => void;
  notify: (m: string) => void;
}) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const sub = row.submission;
  const [editing, setEditing] = useState(!sub);
  const [text, setText] = useState(sub?.text ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (file && file.size > limits.fileMaxMb * 1024 * 1024) {
      return setError(t("edu.assign.tooBig", "Files can be at most {n} MB.", { n: limits.fileMaxMb }));
    }
    setBusy(true);
    setError(null);
    const url = `${base}/${encodeURIComponent(a.id)}/submit`;
    let body: unknown;
    if (file) {
      const fd = new FormData();
      fd.append("learner", row.learnerKey);
      fd.append("text", text);
      fd.append("file", file);
      body = fd;
    } else body = { learner: row.learnerKey, text, removeFile };
    const r = await eduFetch<{ item: Assignment }>(t, url, { body });
    setBusy(false);
    if (!r.ok || !r.data) return setError(r.error);
    onChange(r.data.item);
    setFile(null);
    setRemoveFile(false);
    setEditing(false);
    notify(t("edu.assign.handedIn", "Handed in. The teacher has been told."));
  };

  if (sub && !editing) {
    return (
      <div>
        <p className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
          {sub.status === "REVIEWED" ? (
            <span className={`${PILL} bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]`}>
              {t("edu.assign.marked", "Marked")}
            </span>
          ) : (
            <span className={`${PILL} bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]`}>
              {t("edu.assign.handedInPill", "Handed in")}
            </span>
          )}
          {sub.late && <Late />}
          <span className="text-[color:var(--color-text-subtle)]">{formatWhen(sub.submittedAt, zone, locale)}</span>
        </p>
        {sub.text && <p className="mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{sub.text}</p>}
        <FileLine s={sub} courseId={courseId} notify={notify} />
        {sub.status === "REVIEWED" && (
          <div className="mt-2 rounded-[10px] bg-[color:var(--color-surface-muted)] px-3 py-2">
            {sub.score !== null && a.maxPoints !== null && (
              <p className="text-[14px] font-semibold">{t("edu.assign.mark", "Mark: {s} of {n}", { s: sub.score, n: a.maxPoints })}</p>
            )}
            {sub.feedback && (
              <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                <span className="font-semibold">{t("edu.assign.feedback", "Feedback:")}</span> {sub.feedback}
              </p>
            )}
          </div>
        )}
        {sub.status !== "REVIEWED" && (
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => setEditing(true)}>
            {t("edu.assign.change", "Change what I handed in")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-2.5"
    >
      <div>
        <label htmlFor={`ans-${a.id}-${row.learnerKey}`} className={EDU_LABEL}>
          {t("edu.assign.answerLabel", "Your answer")}
        </label>
        <textarea
          id={`ans-${a.id}-${row.learnerKey}`}
          rows={5}
          maxLength={limits.answerMax}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={TEXTAREA}
        />
      </div>
      {a.allowFile && (
        <div>
          <label htmlFor={`file-${a.id}-${row.learnerKey}`} className={EDU_LABEL}>
            {t("edu.assign.fileLabel", "Attach a file (optional)")}
          </label>
          {sub?.file && !file && !removeFile && (
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <FileLine s={sub} courseId={courseId} notify={notify} />
              <button
                type="button"
                onClick={() => setRemoveFile(true)}
                className="text-[12.5px] font-semibold text-[color:var(--color-danger-ink)] hover:underline"
              >
                {t("edu.assign.removeFile", "Remove file")}
              </button>
            </div>
          )}
          <input
            id={`file-${a.id}-${row.learnerKey}`}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.pptx,.xlsx,application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full max-w-full text-[13px] file:mr-3 file:h-9 file:rounded-full file:border file:border-[color:var(--color-border)] file:bg-[color:var(--color-surface)] file:px-3 file:text-[13px] file:font-medium"
          />
          <span className={EDU_HINT}>
            {t("edu.assign.fileHint", "PDF, photo, Word, PowerPoint or Excel, up to {n} MB.", { n: limits.fileMaxMb })}
          </span>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[12.5px] text-[color:var(--color-danger-ink)]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {sub && (
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setEditing(false)}>
            {t("edu.cancel", "Cancel")}
          </Button>
        )}
        <Button type="submit" size="sm" loading={busy} disabled={!text.trim() && !file && !(sub?.file && !removeFile)}>
          {sub ? t("edu.assign.resubmit", "Hand in again") : t("edu.assign.submit", "Hand in")}
        </Button>
      </div>
    </form>
  );
}

/* ── the teacher ──────────────────────────────────────────────── */

type QuestionDraft = { question: string; options: string[]; answer: number };

function AssignmentForm({
  kind,
  initial,
  limits,
  sessions,
  questionsLocked = false,
  onCancel,
  onSave,
}: {
  kind: "ASSIGNMENT" | "QUIZ";
  initial?: Assignment;
  limits: Limits;
  sessions: SessionRef[];
  questionsLocked?: boolean;
  onCancel: () => void;
  /** Returns an error sentence, or null when saved. */
  onSave: (body: Record<string, unknown>) => Promise<string | null>;
}) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [due, setDue] = useState(toLocalInput(initial?.dueAt ?? null));
  const [sessionId, setSessionId] = useState(initial?.session?.id ?? "");
  const [points, setPoints] = useState(initial?.kind === "ASSIGNMENT" && initial.maxPoints !== null ? String(initial.maxPoints) : kind === "ASSIGNMENT" && !initial ? "10" : "");
  const [allowFile, setAllowFile] = useState(initial?.allowFile ?? true);
  const [questions, setQuestions] = useState<QuestionDraft[]>(
    initial?.questions?.map((q) => ({ question: q.question, options: [...q.options], answer: q.answer ?? 0 })) ?? [
      { question: "", options: ["", ""], answer: 0 },
    ],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setQ = (i: number, q: Partial<QuestionDraft>) => setQuestions((list) => list.map((x, k) => (k === i ? { ...x, ...q } : x)));

  const save = async () => {
    setBusy(true);
    setError(null);
    const body: Record<string, unknown> = {
      title: title.trim(),
      instructions: instructions.trim(),
      dueAt: due ? new Date(due).toISOString() : null,
      sessionId: sessionId || null,
    };
    if (!initial) body.kind = kind;
    if (kind === "ASSIGNMENT") {
      body.maxPoints = points.trim() ? Number(points) : null;
      body.allowFile = allowFile;
    } else if (!questionsLocked) {
      body.questions = questions.map((q) => ({ question: q.question.trim(), options: q.options.map((o) => o.trim()), answer: q.answer }));
    }
    const err = await onSave(body);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className={`${EDU_CARD} mb-4 space-y-3 p-4 sm:p-5`}
    >
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">
        {initial
          ? t("edu.assign.editTitle", "Edit")
          : kind === "QUIZ"
            ? t("edu.assign.newQuiz", "New quiz")
            : t("edu.assign.newAssignment", "New assignment")}
      </h2>
      <div>
        <label htmlFor="as-title" className={EDU_LABEL}>
          {t("edu.assign.titleLabel", "Title")}
        </label>
        <input id="as-title" value={title} maxLength={limits.titleMax} onChange={(e) => setTitle(e.target.value)} className={EDU_FIELD} required />
      </div>
      <div>
        <label htmlFor="as-instr" className={EDU_LABEL}>
          {kind === "QUIZ" ? t("edu.assign.instructionsOptional", "Instructions (optional)") : t("edu.assign.instructions", "Instructions")}
        </label>
        <textarea
          id="as-instr"
          rows={4}
          maxLength={limits.instructionsMax}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          className={TEXTAREA}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="as-due" className={EDU_LABEL}>
            {t("edu.assign.dueLabel", "Due (optional)")}
          </label>
          <input id="as-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className={EDU_FIELD} />
        </div>
        <div>
          <label htmlFor="as-session" className={EDU_LABEL}>
            {t("edu.assign.classLabel", "For a class (optional)")}
          </label>
          <select id="as-session" value={sessionId} onChange={(e) => setSessionId(e.target.value)} className={EDU_FIELD}>
            <option value="">{t("edu.assign.noClass", "The whole course")}</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} · {formatWhen(s.startsAt, zone, locale)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {kind === "ASSIGNMENT" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="as-points" className={EDU_LABEL}>
              {t("edu.assign.pointsLabel", "Points (optional)")}
            </label>
            <input
              id="as-points"
              type="number"
              min={1}
              max={limits.pointsMax}
              inputMode="numeric"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              className={EDU_FIELD}
            />
            <span className={EDU_HINT}>{t("edu.assign.pointsHint", "Leave empty to give feedback only.")}</span>
          </div>
          <label className="flex items-center gap-2 text-[13.5px] sm:mt-6">
            <input type="checkbox" checked={allowFile} onChange={(e) => setAllowFile(e.target.checked)} className="h-4 w-4 accent-[color:var(--color-brand)]" />
            {t("edu.assign.allowFile", "Students can attach a file")}
          </label>
        </div>
      ) : questionsLocked ? (
        <p className="rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[12.5px] text-[color:var(--color-warning-ink)]">
          {t("edu.assign.locked", "Students have answered this quiz, so its questions can't change. Set a new quiz instead.")}
        </p>
      ) : (
        <div className="space-y-3">
          <p className={EDU_SECTION_LABEL}>{t("edu.assign.questions", "Questions")}</p>
          {questions.map((q, i) => (
            <fieldset key={i} className="space-y-2 rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
              <legend className="px-1 text-[12px] font-semibold text-[color:var(--color-text-muted)]">
                {t("edu.assign.questionN", "Question {n}", { n: i + 1 })}
              </legend>
              <input
                aria-label={t("edu.assign.questionN", "Question {n}", { n: i + 1 })}
                value={q.question}
                maxLength={limits.questionMax}
                onChange={(e) => setQ(i, { question: e.target.value })}
                className={EDU_FIELD}
              />
              <p className="text-[12px] text-[color:var(--color-text-muted)]">{t("edu.assign.markRight", "Tick the right answer.")}</p>
              {q.options.map((o, j) => (
                <div key={j} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`right-${i}`}
                    checked={q.answer === j}
                    onChange={() => setQ(i, { answer: j })}
                    aria-label={t("edu.assign.rightOption", "Option {n} is right", { n: j + 1 })}
                    className="h-4 w-4 shrink-0 accent-[color:var(--color-success)]"
                  />
                  <input
                    aria-label={t("edu.assign.optionN", "Option {n}", { n: j + 1 })}
                    value={o}
                    maxLength={limits.optionMax}
                    onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })}
                    className={`${EDU_FIELD} min-w-0 flex-1`}
                  />
                  {q.options.length > limits.optionsMin && (
                    <button
                      type="button"
                      aria-label={t("edu.assign.removeOption", "Remove option")}
                      onClick={() =>
                        setQ(i, {
                          options: q.options.filter((_, k) => k !== j),
                          answer: q.answer === j ? 0 : q.answer > j ? q.answer - 1 : q.answer,
                        })
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[color:var(--color-text-muted)] hover:bg-[color:var(--color-surface-muted)]"
                    >
                      <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden>
                        <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap gap-3">
                {q.options.length < limits.optionsMax && (
                  <button
                    type="button"
                    onClick={() => setQ(i, { options: [...q.options, ""] })}
                    className="text-[12.5px] font-semibold text-[color:var(--color-brand)] hover:underline"
                  >
                    {t("edu.assign.addOption", "Add an option")}
                  </button>
                )}
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setQuestions((list) => list.filter((_, k) => k !== i))}
                    className="text-[12.5px] font-semibold text-[color:var(--color-danger-ink)] hover:underline"
                  >
                    {t("edu.assign.removeQuestion", "Remove question")}
                  </button>
                )}
              </div>
            </fieldset>
          ))}
          {questions.length < limits.questionsMax && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setQuestions((list) => [...list, { question: "", options: ["", ""], answer: 0 }])}
            >
              {t("edu.assign.addQuestion", "Add a question")}
            </Button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-[12.5px] text-[color:var(--color-danger-ink)]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
          {t("edu.cancel", "Cancel")}
        </Button>
        <Button type="submit" size="sm" loading={busy}>
          {initial ? t("edu.assign.save", "Save") : t("edu.assign.set", "Set it")}
        </Button>
      </div>
    </form>
  );
}

function TeacherAssignment({
  a,
  courseId,
  base,
  limits,
  sessions,
  onChange,
  onDelete,
  notify,
}: {
  a: Assignment;
  courseId: string;
  base: string;
  limits: Limits;
  sessions: SessionRef[];
  onChange: (a: Assignment) => void;
  onDelete: () => void;
  notify: (m: string) => void;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [open, setOpen] = useState(false);
  const [subs, setSubs] = useState<Submissions | null>(null);
  const url = `${base}/${encodeURIComponent(a.id)}`;

  const loadSubs = async () => {
    const r = await eduFetch<Submissions>(t, `${url}/submissions`);
    if (!r.ok || !r.data) return notify(r.error ?? "");
    setSubs(r.data);
    onChange({ ...r.data.assignment, counts: a.counts, mine: null });
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void loadSubs();
  };

  if (editing) {
    return (
      <li>
        <AssignmentForm
          kind={a.kind}
          initial={a}
          limits={limits}
          sessions={sessions}
          questionsLocked={a.kind === "QUIZ" && (a.counts?.submitted ?? 0) > 0}
          onCancel={() => setEditing(false)}
          onSave={async (body) => {
            const r = await eduFetch<{ item: Assignment }>(t, url, { method: "PATCH", body });
            if (!r.ok || !r.data) return r.error;
            onChange(r.data.item);
            setEditing(false);
            return null;
          }}
        />
      </li>
    );
  }

  return (
    <li className={`${EDU_CARD} p-4 sm:p-5`}>
      <AssignmentHead a={a} />
      {a.kind === "QUIZ" && a.questions && (
        <details className="mt-2 text-[13px]">
          <summary className="cursor-pointer font-semibold text-[color:var(--color-brand)]">
            {t("edu.assign.showQuestions", "Show questions and answers")}
          </summary>
          <ol className="mt-2 space-y-2">
            {a.questions.map((q, i) => (
              <li key={i}>
                <p className="break-words font-medium">
                  {i + 1}. {q.question}
                </p>
                <ul className="mt-0.5 pl-4 text-[color:var(--color-text-muted)]">
                  {q.options.map((o, j) => (
                    <li key={j} className={q.answer === j ? "font-semibold text-[color:var(--color-success-ink)]" : ""}>
                      {o}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </details>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[color:var(--color-border-soft)] pt-3">
        {a.counts && (
          <span className="mr-auto text-[12.5px] tabular-nums text-[color:var(--color-text-muted)]">
            {t("edu.assign.counts", "{s} of {n} handed in · {r} marked", { s: a.counts.submitted, n: a.counts.learners, r: a.counts.reviewed })}
          </span>
        )}
        <Button size="sm" variant={open ? "primary" : "secondary"} onClick={toggle} aria-expanded={open}>
          {t("edu.assign.seeWork", "Work handed in")}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
          {t("edu.assign.edit", "Edit")}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
          {t("edu.assign.delete", "Delete")}
        </Button>
      </div>

      {open && (
        <div className="mt-3">
          {!subs ? (
            <SkeletonLines n={2} />
          ) : subs.learners.length === 0 ? (
            <p className="text-[13px] text-[color:var(--color-text-muted)]">{t("edu.assign.noStudents", "No students are enrolled yet.")}</p>
          ) : (
            <ul className="space-y-2">
              {subs.learners.map((l) => (
                <SubmissionRow
                  key={l.enrollmentId}
                  learner={l}
                  a={a}
                  courseId={courseId}
                  notify={notify}
                  onReviewed={(d) => {
                    setSubs(d);
                    const reviewed = d.learners.filter((x) => x.submission?.status === "REVIEWED").length;
                    if (a.counts) onChange({ ...a, counts: { ...a.counts, reviewed } });
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t("edu.assign.deleteTitle", "Delete \"{title}\"?", { title: a.title })}
          message={t("edu.assign.deleteBody", "Work handed in for it is deleted too. This can't be undone.")}
          confirmLabel={t("edu.assign.delete", "Delete")}
          cancelLabel={t("edu.cancel", "Cancel")}
          loading={deleting}
          onConfirm={async () => {
            setDeleting(true);
            const r = await eduFetch<{ ok: true }>(t, url, { method: "DELETE" });
            setDeleting(false);
            setConfirmDelete(false);
            if (!r.ok) return notify(r.error ?? "");
            onDelete();
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </li>
  );
}

function SubmissionRow({
  learner: l,
  a,
  courseId,
  notify,
  onReviewed,
}: {
  learner: Submissions["learners"][number];
  a: Assignment;
  courseId: string;
  notify: (m: string) => void;
  onReviewed: (d: Submissions) => void;
}) {
  const t = useT();
  const zone = useViewerZone();
  const { locale } = useLocale();
  const s = l.submission;
  const [marking, setMarking] = useState(false);
  const [score, setScore] = useState(s?.score !== null && s?.score !== undefined ? String(s.score) : "");
  const [feedback, setFeedback] = useState(s?.feedback ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!s) return;
    setBusy(true);
    setError(null);
    const r = await eduFetch<Submissions>(
      t,
      `/api/user/education/courses/${encodeURIComponent(courseId)}/submissions/${encodeURIComponent(s.id)}/review`,
      { body: { ...(a.kind === "ASSIGNMENT" && a.maxPoints !== null ? { score: score.trim() === "" ? null : Number(score) } : {}), feedback: feedback.trim() || null } },
    );
    setBusy(false);
    if (!r.ok || !r.data) return setError(r.error);
    setMarking(false);
    onReviewed(r.data);
    notify(t("edu.assign.markedToast", "Marked. The student has been told."));
  };

  return (
    <li className="rounded-[12px] border border-[color:var(--color-border-soft)] p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words text-[13.5px] font-semibold">{l.name}</span>
        {l.childAge !== null && (
          <span className="text-[12px] text-[color:var(--color-text-subtle)]">
            {t("edu.assign.childOf", "age {age}, {parent}'s child", { age: l.childAge, parent: l.parent?.name ?? "" })}
          </span>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {!s ? (
            <span className={`${PILL} bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]`}>
              {t("edu.assign.notYet", "Not handed in")}
            </span>
          ) : s.status === "REVIEWED" ? (
            <span className={`${PILL} bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]`}>
              {s.score !== null && a.maxPoints !== null
                ? t("edu.assign.markShort", "{s}/{n}", { s: s.score, n: a.maxPoints })
                : t("edu.assign.marked", "Marked")}
            </span>
          ) : (
            <span className={`${PILL} bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]`}>
              {t("edu.assign.toMark", "To mark")}
            </span>
          )}
          {s?.late && <Late />}
        </span>
      </div>
      {s && (
        <>
          <p className="mt-0.5 text-[11.5px] text-[color:var(--color-text-subtle)]">{formatWhen(s.submittedAt, zone, locale)}</p>
          {s.text && <p className="mt-1.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{s.text}</p>}
          <FileLine s={s} courseId={courseId} notify={notify} />
          {s.feedback && !marking && (
            <p className="mt-1.5 whitespace-pre-wrap break-words text-[12.5px] text-[color:var(--color-text-muted)]">
              <span className="font-semibold">{t("edu.assign.feedback", "Feedback:")}</span> {s.feedback}
            </p>
          )}
          {a.kind === "ASSIGNMENT" &&
            (marking ? (
              <div className="mt-2 space-y-2">
                {a.maxPoints !== null && (
                  <label className="flex flex-wrap items-center gap-2 text-[13px]">
                    {t("edu.assign.markLabel", "Mark")}
                    <input
                      type="number"
                      min={0}
                      max={a.maxPoints}
                      inputMode="numeric"
                      value={score}
                      onChange={(e) => setScore(e.target.value)}
                      className="h-9 w-20 rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-2 text-[14px] outline-none focus:border-[color:var(--color-brand)]"
                    />
                    <span className="text-[color:var(--color-text-muted)]">{t("edu.assign.outOf", "out of {n}", { n: a.maxPoints })}</span>
                  </label>
                )}
                <textarea
                  aria-label={t("edu.assign.feedbackLabel", "Feedback")}
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder={t("edu.assign.feedbackPlaceholder", "What went well, and what to work on.")}
                  className={TEXTAREA}
                />
                {error && (
                  <p role="alert" className="text-[12.5px] text-[color:var(--color-danger-ink)]">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="secondary" size="sm" disabled={busy} onClick={() => setMarking(false)}>
                    {t("edu.cancel", "Cancel")}
                  </Button>
                  <Button size="sm" loading={busy} onClick={() => void save()}>
                    {t("edu.assign.saveMark", "Save and tell the student")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => setMarking(true)}>
                {s.status === "REVIEWED" ? t("edu.assign.changeMark", "Change mark") : t("edu.assign.markIt", "Mark")}
              </Button>
            ))}
        </>
      )}
    </li>
  );
}

export function AssignmentsLink({ slug }: { slug: string }) {
  const t = useT();
  return (
    <Link href={`/education/courses/${encodeURIComponent(slug)}/assignments`} className="font-semibold text-[color:var(--color-brand)] hover:underline">
      {t("edu.assign.courseLink", "Assignments and quizzes")}
    </Link>
  );
}
