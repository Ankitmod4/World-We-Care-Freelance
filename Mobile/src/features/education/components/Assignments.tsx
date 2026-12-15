/**
 * Assignments and quizzes (part 8): the pieces the assignments screen is made of.
 *
 * - `AssignmentHead`: kind, title, due date, the class it is for, points.
 * - `LearnerWork`: one learner's side: answer a quiz once (then the score and
 *   the right answers), or hand in written work (text and/or a file) and hand
 *   it in again until the teacher marks it; then the points and feedback.
 * - `AssignmentForm`: the teacher sets or changes an assignment or a quiz,
 *   with the question builder (2–6 options, one right answer each). A quiz's
 *   questions lock once someone has answered.
 * - `SubmissionsPanel`: the teacher sees every enrolled learner's work and
 *   marks written work with points and/or feedback.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, DateTimeField, Icon, IconButton, IconTile, SelectField, SkeletonRow, StatusPill, TextField, Toggle, toast, useCardLook, type IconName, type SelectOption } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import {
  MATERIAL_MIME_TYPES,
  openSubmissionFile,
  pickMaterialFile,
  pickMaterialPhoto,
  useCreateAssignment,
  useReviewSubmission,
  useSubmissions,
  useSubmitWork,
  useUpdateAssignment,
  type PickedMaterialFile,
} from "../api";
import { classDay } from "../format";
import { fileType, materialLook, useMaterialSize } from "./Materials";

type Learner = NonNullable<Ed.Assignment["mine"]>[number];
type SessionPick = Pick<Ed.Session, "id" | "title" | "startsAt" | "status">;

const KIND_ICON: Record<Ed.AssignmentKind, IconName> = { ASSIGNMENT: "edit-note", QUIZ: "poll" };

/** "Due Tue, Dec 15 · 9:00 PM" or "Was due …", and whether it has passed. */
export function dueLine(t: TFunction, dueAt: string | null): { text: string; past: boolean } | null {
  if (!dueAt) return null;
  const past = new Date(dueAt).getTime() < Date.now();
  return {
    text: past ? t("mobile.edu.work.wasDue", "Was due {when}", { when: classDay(t, dueAt) }) : t("mobile.edu.work.due", "Due {when}", { when: classDay(t, dueAt) }),
    past,
  };
}

/** Kind, title, due date, class, points. */
export function AssignmentHead({ a }: { a: Ed.Assignment }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const due = dueLine(t, a.dueAt);
  const quiz = a.kind === "QUIZ";
  const facts = [
    quiz
      ? t.plural("mobile.edu.work.questionCount", a.questions?.length ?? a.maxPoints ?? 0, { one: "{count} question", other: "{count} questions" })
      : a.maxPoints
        ? t("mobile.edu.work.outOf", "Out of {points} points", { points: t.number(a.maxPoints) })
        : t("mobile.edu.work.feedbackOnly", "Feedback only"),
    a.session ? t("mobile.edu.work.forClass", "For {title}", { title: a.session.title }) : null,
  ].filter(Boolean);
  return (
    <View style={{ flexDirection: "row", gap: spacing.md }}>
      <IconTile icon={KIND_ICON[a.kind]} />
      <View style={{ flex: 1, gap: 3 }}>
        <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>
          {quiz ? t("mobile.edu.work.kindQuiz", "Quiz") : t("mobile.edu.work.kindAssignment", "Assignment")}
        </AppText>
        <AppText accessibilityRole="header" style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
          {a.title}
        </AppText>
        {due ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="schedule" size={15} color={due.past ? colors.textMuted : colors.text} />
            <AppText style={{ flex: 1, fontSize: 13, lineHeight: 18, color: due.past ? colors.textMuted : colors.text }}>{due.text}</AppText>
          </View>
        ) : null}
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {facts.join(" · ")}
        </AppText>
      </View>
    </View>
  );
}

/** The instructions, when there are any. */
export function Instructions({ text, lines }: { text: string; lines?: number }) {
  if (!text.trim()) return null;
  return (
    <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }} numberOfLines={lines}>
      {text}
    </AppText>
  );
}

/* ── learner ────────────────────────────────────────────────── */

/** One learner's work on one assignment or quiz. */
export function LearnerWork({ slug, a, row, limits, showName }: { slug: string; a: Ed.Assignment; row: Learner; limits: Ed.AssignmentLimits; showName: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: spacing.sm }}>
      {showName ? (
        <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "700" }} accessibilityRole="header">
          {row.learnerKey === "self" ? t("mobile.edu.family.youName", "{name} (you)", { name: row.learnerName }) : row.learnerName}
        </AppText>
      ) : null}
      {a.kind === "QUIZ" ? <QuizWork slug={slug} a={a} row={row} /> : <WrittenWork slug={slug} a={a} row={row} limits={limits} />}
    </View>
  );
}

/** One option row: a radio to choose, or the marked result. */
function OptionRow({
  label,
  state,
  onPress,
  disabled,
}: {
  label: string;
  state: "off" | "on" | "picked" | "right" | "wrong" | "missed";
  onPress?: () => void;
  disabled?: boolean;
}) {
  const { colors, spacing, radius, scheme } = useTheme();
  const t = useT();
  const icon: IconName =
    state === "right"
      ? "check-circle"
      : state === "wrong"
        ? "cancel"
        : state === "missed"
          ? "check-circle-outline"
          : state === "on" || state === "picked"
            ? "radio-button-checked"
            : "radio-button-unchecked";
  const tint =
    state === "right" ? statusColors.success : state === "wrong" ? statusColors.danger : state === "missed" ? statusColors.success : state === "on" || state === "picked" ? colors.brand : colors.textMuted;
  const marked = state === "right" || state === "wrong" || state === "missed" || state === "picked";
  const note =
    state === "right"
      ? t("mobile.edu.work.yourRight", "Your answer, right")
      : state === "wrong" || state === "picked"
        ? t("mobile.edu.work.yourWrong", "Your answer")
        : state === "missed"
          ? t("mobile.edu.work.rightAnswer", "Right answer")
          : null;
  const body = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm + 2,
        paddingVertical: spacing.sm + 1,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: state === "off" ? (scheme === "dark" ? "rgba(255,255,255,0.10)" : colors.border) : tint,
        backgroundColor: state === "off" ? "transparent" : `${tint}1A`,
      }}
    >
      <Icon name={icon} size={20} color={tint} />
      <View style={{ flex: 1 }}>
        <AppText style={{ fontSize: 14.5, lineHeight: 20 }}>{label}</AppText>
        {note ? (
          <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16 }}>
            {note}
          </AppText>
        ) : null}
      </View>
    </View>
  );
  if (marked || !onPress) return body;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: state === "on", disabled }} accessibilityLabel={label}>
      {body}
    </Pressable>
  );
}

function QuizWork({ slug, a, row }: { slug: string; a: Ed.Assignment; row: Learner }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const questions = a.questions ?? [];
  const sub = row.submission;
  const submit = useSubmitWork(slug);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [error, setError] = useState<string | null>(null);

  if (sub) {
    const chosen = sub.answers ?? [];
    // The right answers show once everyone on the account has answered.
    const revealed = questions.every((q) => q.answer !== undefined);
    return (
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
          <StatusPill label={t("mobile.edu.work.answered", "Answered")} color={statusColors.success} />
          {sub.late ? <StatusPill label={t("mobile.edu.work.late", "Late")} color={statusColors.warning} /> : null}
          <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "700" }}>
            {t("mobile.edu.work.quizScore", "{score} of {max} right", { score: t.number(sub.score ?? 0), max: t.number(questions.length) })}
          </AppText>
        </View>
        {!revealed ? (
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.edu.work.answersLater", "The right answers show once everyone on your account has answered.")}
          </AppText>
        ) : null}
        {questions.map((q, i) => (
          <View key={i} style={{ gap: spacing.xs + 2 }}>
            <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }}>{t("mobile.edu.work.questionN", "{n}. {question}", { n: t.number(i + 1), question: q.question })}</AppText>
            {q.options.map((o, j) => {
              const mine = chosen[i] === j;
              const right = q.answer === j;
              return <OptionRow key={j} label={o} state={!revealed ? (mine ? "picked" : "off") : mine && right ? "right" : mine ? "wrong" : right ? "missed" : "off"} />;
            })}
          </View>
        ))}
        {sub.feedback ? <Feedback text={sub.feedback} /> : null}
      </View>
    );
  }

  const done = answers.every((x) => x !== null);
  const send = async () => {
    if (!done || submit.isPending) return;
    const ok = await confirmAction({
      title: t("mobile.edu.work.quizConfirmTitle", "Send your answers?"),
      message: t("mobile.edu.work.quizConfirm", "A quiz is answered once, and you'll see your score straight away."),
      confirmText: t("mobile.edu.work.quizSend", "Send answers"),
    });
    if (!ok) return;
    setError(null);
    submit.mutate(
      { id: a.id, learner: row.learnerKey, answers: answers as number[] },
      {
        onSuccess: () => toast(t("mobile.edu.work.quizSent", "Answers sent."), "success"),
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      {questions.map((q, i) => (
        <View key={i} style={{ gap: spacing.xs + 2 }} accessibilityRole="radiogroup" accessibilityLabel={q.question}>
          <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }}>{t("mobile.edu.work.questionN", "{n}. {question}", { n: t.number(i + 1), question: q.question })}</AppText>
          {q.options.map((o, j) => (
            <OptionRow
              key={j}
              label={o}
              state={answers[i] === j ? "on" : "off"}
              disabled={submit.isPending}
              onPress={() => setAnswers((prev) => prev.map((x, k) => (k === i ? j : x)))}
            />
          ))}
        </View>
      ))}
      {error ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.danger }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : !done ? (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.work.answerAll", "Answer every question to send. You can answer once.")}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row" }}>
        <Button title={t("mobile.edu.work.quizSend", "Send answers")} icon="send" size="sm" loading={submit.isPending} disabled={!done} onPress={() => void send()} />
      </View>
    </View>
  );
}

/** The teacher's words on a piece of work. */
function Feedback({ text }: { text: string }) {
  const { colors, spacing, radius, scheme } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: 4, padding: spacing.md, borderRadius: radius.md, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.05)" : colors.surfaceAlt }}>
      <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" }}>
        {t("mobile.edu.work.feedback", "Teacher's feedback")}
      </AppText>
      <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }}>
        {text}
      </AppText>
    </View>
  );
}

/** A handed-in file: icon, name, size, Open. */
function FileLine({
  name,
  mime,
  bytes,
  onOpen,
  opening,
  action,
}: {
  name: string;
  mime: string;
  bytes: number | null;
  onOpen?: () => void;
  opening?: boolean;
  action?: React.ReactNode;
}) {
  const { spacing } = useTheme();
  const t = useT();
  const size = useMaterialSize();
  const look = materialLook(fileType(mime, name));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <IconTile icon={look.icon} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
          {name}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
          {[t.msg(look.label), bytes ? size(bytes) : null].filter(Boolean).join(" · ")}
        </AppText>
      </View>
      {onOpen ? <Button title={t("mobile.edu.work.open", "Open")} variant="secondary" size="xs" loading={opening} onPress={onOpen} /> : null}
      {action}
    </View>
  );
}

function useOpenSubmission(slug: string) {
  const t = useT();
  const [opening, setOpening] = useState<string | null>(null);
  const open = async (submissionId: string) => {
    if (opening) return;
    setOpening(submissionId);
    try {
      await openSubmissionFile(slug, submissionId);
    } catch (err) {
      toast(errorMessage(err, t("mobile.edu.materials.openFailed", "Couldn't open it. Try again.")), "error");
    } finally {
      setOpening(null);
    }
  };
  return { open, opening };
}

/** Status pills for a piece of written work. */
function WorkPills({ sub }: { sub: Ed.Submission }) {
  const t = useT();
  return (
    <>
      {sub.status === "REVIEWED" ? (
        <StatusPill label={t("mobile.edu.work.marked", "Marked")} color={statusColors.success} />
      ) : (
        <StatusPill label={t("mobile.edu.work.handedIn", "Handed in")} color={statusColors.gold} />
      )}
      {sub.late ? <StatusPill label={t("mobile.edu.work.late", "Late")} color={statusColors.warning} /> : null}
    </>
  );
}

function WrittenWork({ slug, a, row, limits }: { slug: string; a: Ed.Assignment; row: Learner; limits: Ed.AssignmentLimits }) {
  const { spacing } = useTheme();
  const t = useT();
  const sub = row.submission;
  const [editing, setEditing] = useState(false);
  const { open, opening } = useOpenSubmission(slug);

  if (!sub || editing) {
    return <WorkForm slug={slug} a={a} row={row} limits={limits} onDone={sub ? () => setEditing(false) : undefined} />;
  }
  const reviewed = sub.status === "REVIEWED";
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
        <WorkPills sub={sub} />
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.work.handedInWhen", "Handed in {when}", { when: classDay(t, sub.submittedAt) })}
        </AppText>
      </View>
      {reviewed && sub.score !== null && a.maxPoints ? (
        <AppText style={{ fontSize: 15, lineHeight: 21, fontWeight: "700" }}>
          {t("mobile.edu.work.points", "{score} of {max} points", { score: t.number(sub.score), max: t.number(a.maxPoints) })}
        </AppText>
      ) : null}
      {sub.text ? (
        <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }}>
          {sub.text}
        </AppText>
      ) : null}
      {sub.file ? <FileLine name={sub.file.name} mime={sub.file.mime} bytes={sub.file.bytes} opening={opening === sub.id} onOpen={() => void open(sub.id)} /> : null}
      {sub.feedback ? <Feedback text={sub.feedback} /> : null}
      {reviewed ? (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.work.lockedReviewed", "The teacher has marked this, so it can't change.")}
        </AppText>
      ) : (
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.edu.work.change", "Change your work")} icon="edit" variant="secondary" size="sm" onPress={() => setEditing(true)} />
        </View>
      )}
    </View>
  );
}

/** Write an answer and/or attach a file, then hand it in. */
function WorkForm({ slug, a, row, limits, onDone }: { slug: string; a: Ed.Assignment; row: Learner; limits: Ed.AssignmentLimits; onDone?: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const sub = row.submission;
  const submit = useSubmitWork(slug);
  const [text, setText] = useState(sub?.text ?? "");
  const [picked, setPicked] = useState<PickedMaterialFile | null>(null);
  const [dropOld, setDropOld] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = submit.isPending;

  const oldFile = sub?.file && !dropOld ? sub.file : null;
  const tText = text.trim();
  const tooBig = !!picked?.size && picked.size > limits.fileMaxMb * 1024 * 1024;
  const wrongType = !!picked && !(MATERIAL_MIME_TYPES as readonly string[]).includes(picked.mimeType) && fileType(picked.mimeType, picked.name) === "file";
  const blocker = tooBig
    ? t("mobile.edu.materials.fileTooBig", "That file is over {mb} MB. Choose a smaller one.", { mb: t.number(limits.fileMaxMb) })
    : wrongType
      ? t("mobile.edu.materials.fileType", "Send a PDF, a photo (JPEG, PNG or WebP), or a Word, PowerPoint or Excel file.")
      : !tText && !picked && !oldFile
        ? a.allowFile
          ? t("mobile.edu.work.needAnswerOrFile", "Write an answer or attach a file.")
          : t("mobile.edu.work.needAnswer", "Write an answer.")
        : null;

  const pick = async (from: "file" | "photo") => {
    try {
      const f = from === "file" ? await pickMaterialFile() : await pickMaterialPhoto();
      if (f) setPicked(f);
    } catch {
      toast(t("mobile.edu.materials.pickFailed", "Couldn't open the picker. Try again."), "error");
    }
  };

  const send = () => {
    if (blocker || busy) return;
    setError(null);
    if (picked) setProgress(0);
    submit.mutate(
      {
        id: a.id,
        learner: row.learnerKey,
        text: tText,
        ...(picked ? { file: picked, onProgress: setProgress } : {}),
        ...(!picked && sub?.file && dropOld ? { removeFile: true } : {}),
      },
      {
        onSuccess: () => {
          toast(sub ? t("mobile.edu.work.resent", "Your work was updated.") : t("mobile.edu.work.sent", "Work handed in. Your teacher has been told."), "success");
          onDone?.();
        },
        onError: (err) => setError(errorMessage(err)),
        onSettled: () => setProgress(null),
      },
    );
  };

  const uploading =
    progress !== null && progress > 0
      ? t("mobile.edu.materials.uploadingPercent", "Uploading… {percent}%", { percent: t.number(Math.round(progress * 100)) })
      : t("mobile.edu.materials.uploading", "Uploading…");

  return (
    <View style={{ gap: spacing.md }}>
      <TextField
        label={t("mobile.edu.work.answerLabel", "Your answer")}
        value={text}
        onChangeText={(v) => setText(v.slice(0, limits.answerMax))}
        multiline
        editable={!busy}
        placeholder={a.allowFile ? t("mobile.edu.work.answerPlaceholderFile", "Write here, or attach a file below") : t("mobile.edu.work.answerPlaceholder", "Write your answer here")}
        hint={text.length > limits.answerMax * 0.8 ? t("mobile.edu.chat.counter", "{count} of {max} characters", { count: t.number(text.length), max: t.number(limits.answerMax) }) : undefined}
        style={{ minHeight: 110 }}
      />
      {a.allowFile ? (
        picked ? (
          <FileLine
            name={picked.name}
            mime={picked.mimeType}
            bytes={picked.size}
            action={<IconButton icon="close" label={t("mobile.edu.work.removeFile", "Take the file off")} disabled={busy} onPress={() => setPicked(null)} />}
          />
        ) : oldFile ? (
          <FileLine
            name={oldFile.name}
            mime={oldFile.mime}
            bytes={oldFile.bytes}
            action={<IconButton icon="close" label={t("mobile.edu.work.removeFile", "Take the file off")} disabled={busy} onPress={() => setDropOld(true)} />}
          />
        ) : (
          <View style={{ gap: spacing.xs + 2 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button title={t("mobile.edu.materials.addFile", "Add a file")} icon="description" variant="secondary" size="sm" disabled={busy} onPress={() => void pick("file")} />
              <Button title={t("mobile.edu.materials.addPhoto", "Add a photo")} icon="photo-library" variant="secondary" size="sm" disabled={busy} onPress={() => void pick("photo")} />
            </View>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
              {t("mobile.edu.work.fileHint", "PDF, photo, Word, PowerPoint or Excel, up to {mb}\u00A0MB.", { mb: t.number(limits.fileMaxMb) })}
            </AppText>
          </View>
        )
      ) : null}

      {busy && picked ? (
        <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
          {uploading}
        </AppText>
      ) : error || ((tooBig || wrongType) && blocker) ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.danger }} accessibilityLiveRegion="polite">
          {error ?? blocker}
        </AppText>
      ) : a.dueAt && new Date(a.dueAt).getTime() < Date.now() ? (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.work.lateNote", "The due date has passed. You can still hand it in; it will show as late.")}
        </AppText>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button
          title={sub ? t("mobile.edu.work.resend", "Hand in again") : t("mobile.edu.work.send", "Hand in")}
          icon="send"
          size="sm"
          loading={busy}
          disabled={!!blocker}
          onPress={send}
        />
        {onDone ? <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={busy} onPress={onDone} /> : null}
      </View>
    </View>
  );
}

/* ── teacher: set and change ────────────────────────────────── */

interface DraftQuestion {
  question: string;
  options: string[];
  answer: number | null;
}

const blankQuestion = (): DraftQuestion => ({ question: "", options: ["", ""], answer: null });

export interface AssignmentFormProps {
  slug: string;
  limits: Ed.AssignmentLimits;
  sessions: readonly SessionPick[];
  /** New: which kind. Editing: taken from the item. */
  kind: Ed.AssignmentKind;
  editing?: Ed.Assignment;
  onDone: () => void;
}

export function AssignmentForm({ slug, limits, sessions, kind, editing, onDone }: AssignmentFormProps) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const create = useCreateAssignment(slug);
  const update = useUpdateAssignment(slug);
  const busy = create.isPending || update.isPending;
  const quiz = kind === "QUIZ";
  const locked = !!editing && quiz && (editing.counts?.submitted ?? 0) > 0;

  const [title, setTitle] = useState(editing?.title ?? "");
  const [instructions, setInstructions] = useState(editing?.instructions ?? "");
  const [due, setDue] = useState<Date | null>(editing?.dueAt ? new Date(editing.dueAt) : null);
  const firstSession = editing?.session?.id ?? "";
  const [sessionId, setSessionId] = useState(firstSession);
  const [points, setPoints] = useState(editing && !quiz && editing.maxPoints ? String(editing.maxPoints) : "");
  const [allowFile, setAllowFile] = useState(editing ? editing.allowFile : true);
  const [questions, setQuestions] = useState<DraftQuestion[]>(() =>
    editing?.questions?.length ? editing.questions.map((q) => ({ question: q.question, options: [...q.options], answer: q.answer ?? null })) : [blankQuestion()],
  );
  const [serverError, setServerError] = useState<string | null>(null);

  const tTitle = title.trim();
  const tInstr = instructions.trim();
  const pointsNum = points.trim() ? Number(points.trim()) : null;
  const firstBadQuestion = quiz && !locked ? questions.findIndex((q) => !q.question.trim() || q.options.some((o) => !o.trim()) || q.answer === null) : -1;
  const blocker =
    tTitle.length < 2
      ? t("mobile.edu.work.needTitle", "Give it a title.")
      : !quiz && tInstr.length < limits.instructionsMin
        ? t("mobile.edu.work.needInstructions", "Write the instructions (at least {n} characters).", { n: t.number(limits.instructionsMin) })
        : !quiz && pointsNum !== null && (!Number.isInteger(pointsNum) || pointsNum < 1 || pointsNum > limits.pointsMax)
          ? t("mobile.edu.work.pointsRange", "Points go from 1 to {max}, or leave it empty for feedback only.", { max: t.number(limits.pointsMax) })
          : firstBadQuestion >= 0
            ? t("mobile.edu.work.needQuestion", "Finish question {n}: the question, every option and the right answer.", { n: t.number(firstBadQuestion + 1) })
            : null;

  const sessionOptions: SelectOption<string>[] = sessions
    .filter((s) => s.status !== "CANCELLED" || s.id === firstSession)
    .map((s) => ({ value: s.id, label: s.title, hint: classDay(t, s.startsAt) }));
  if (editing?.session && !sessionOptions.some((o) => o.value === editing.session?.id)) {
    sessionOptions.unshift({ value: editing.session.id, label: editing.session.title, hint: classDay(t, editing.session.startsAt) });
  }

  const setQ = (i: number, patch: Partial<DraftQuestion>) => setQuestions((prev) => prev.map((q, k) => (k === i ? { ...q, ...patch } : q)));

  const save = () => {
    if (blocker || busy) return;
    setServerError(null);
    const dueIso = due ? due.toISOString() : null;
    const body: Ed.AssignmentInput = {
      title: tTitle,
      instructions: tInstr,
      ...(!editing || dueIso !== (editing.dueAt ? new Date(editing.dueAt).toISOString() : null) ? { dueAt: dueIso } : {}),
      ...(!editing || sessionId !== firstSession ? { sessionId: sessionId || null } : {}),
      ...(quiz
        ? locked
          ? {}
          : { questions: questions.map((q) => ({ question: q.question.trim(), options: q.options.map((o) => o.trim()), answer: q.answer ?? 0 })) }
        : { maxPoints: pointsNum, allowFile }),
    };
    const onError = (err: unknown) => setServerError(errorMessage(err));
    if (editing) {
      update.mutate(
        { id: editing.id, body },
        {
          onSuccess: () => {
            toast(t("mobile.edu.work.saved", "Saved."), "success");
            onDone();
          },
          onError,
        },
      );
      return;
    }
    create.mutate(
      { ...body, kind },
      {
        onSuccess: () => {
          toast(quiz ? t("mobile.edu.work.quizSet", "Quiz set. Your students have been told.") : t("mobile.edu.work.assignmentSet", "Assignment set. Your students have been told."), "success");
          onDone();
        },
        onError,
      },
    );
  };

  const heading = editing
    ? quiz
      ? t("mobile.edu.work.editQuiz", "Change the quiz")
      : t("mobile.edu.work.editAssignment", "Change the assignment")
    : quiz
      ? t("mobile.edu.work.newQuiz", "New quiz")
      : t("mobile.edu.work.newAssignment", "New assignment");

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <AppText accessibilityRole="header" style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
        {heading}
      </AppText>
      <TextField
        label={t("mobile.edu.work.titleLabel", "Title")}
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, limits.titleMax))}
        maxLength={limits.titleMax}
        editable={!busy}
        placeholder={quiz ? t("mobile.edu.work.quizTitlePlaceholder", "e.g. Fractions check") : t("mobile.edu.work.titlePlaceholder", "e.g. Write about your week")}
      />
      <TextField
        label={quiz ? t("mobile.edu.work.instructionsOptional", "Instructions (optional)") : t("mobile.edu.work.instructionsLabel", "Instructions")}
        value={instructions}
        onChangeText={(v) => setInstructions(v.slice(0, limits.instructionsMax))}
        multiline
        editable={!busy}
        placeholder={t("mobile.edu.work.instructionsPlaceholder", "What should your students do?")}
        hint={instructions.length > limits.instructionsMax * 0.8 ? t("mobile.edu.chat.counter", "{count} of {max} characters", { count: t.number(instructions.length), max: t.number(limits.instructionsMax) }) : undefined}
        style={{ minHeight: 90 }}
      />
      <DateTimeField
        label={t("mobile.edu.work.dueLabel", "Due (optional)")}
        value={due}
        onChange={setDue}
        mode="datetime"
        minimumDate={new Date()}
        clearable
        disabled={busy}
        placeholder={t("mobile.edu.work.noDue", "No due date")}
      />
      <SelectField
        label={t("mobile.edu.work.classLabel", "Which class is it for?")}
        value={sessionId}
        options={sessionOptions}
        onChange={setSessionId}
        onClear={() => setSessionId("")}
        clearLabel={t("mobile.edu.materials.noClass", "General (the whole course)")}
        placeholder={t("mobile.edu.materials.noClass", "General (the whole course)")}
        disabled={busy || (!sessionOptions.length && !sessionId)}
      />

      {!quiz ? (
        <>
          <TextField
            label={t("mobile.edu.work.pointsLabel", "Points (optional)")}
            value={points}
            onChangeText={(v) => setPoints(v.replace(/[^0-9]/g, "").slice(0, 4))}
            keyboardType="number-pad"
            editable={!busy}
            placeholder={t("mobile.edu.work.pointsPlaceholder", "e.g. 10")}
            hint={t("mobile.edu.work.pointsHint", "Leave it empty to give feedback only.")}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }}>{t("mobile.edu.work.allowFile", "Students can attach a file")}</AppText>
              <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                {t("mobile.edu.work.allowFileHint", "A PDF, photo or Office file, up to {mb}\u00A0MB.", { mb: t.number(limits.fileMaxMb) })}
              </AppText>
            </View>
            <Toggle value={allowFile} onValueChange={setAllowFile} disabled={busy} accessibilityLabel={t("mobile.edu.work.allowFile", "Students can attach a file")} />
          </View>
        </>
      ) : locked ? (
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
          <Icon name="lock-outline" size={18} color={colors.textMuted} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
            {t("mobile.edu.work.questionsLocked", "Students have already answered, so the questions can't change. Set a new quiz instead.")}
          </AppText>
        </View>
      ) : (
        <QuestionBuilder questions={questions} limits={limits} busy={busy} setQ={setQ} setQuestions={setQuestions} />
      )}

      {serverError || blocker ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: serverError ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
          {serverError ?? blocker}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button
          title={editing ? t("mobile.edu.materials.save", "Save") : quiz ? t("mobile.edu.work.setQuiz", "Set quiz") : t("mobile.edu.work.setAssignment", "Set assignment")}
          icon={editing ? "check" : "send"}
          size="sm"
          loading={busy}
          disabled={!!blocker}
          onPress={save}
        />
        <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={busy} onPress={onDone} />
      </View>
    </View>
  );
}

function QuestionBuilder({
  questions,
  limits,
  busy,
  setQ,
  setQuestions,
}: {
  questions: DraftQuestion[];
  limits: Ed.AssignmentLimits;
  busy: boolean;
  setQ: (i: number, patch: Partial<DraftQuestion>) => void;
  setQuestions: (fn: (prev: DraftQuestion[]) => DraftQuestion[]) => void;
}) {
  const { colors, spacing, radius, scheme } = useTheme();
  const t = useT();
  const line = scheme === "dark" ? "rgba(255,255,255,0.08)" : colors.border;
  return (
    <View style={{ gap: spacing.md }}>
      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
        {t("mobile.edu.work.builderHint", "Tap the circle next to the right answer. Students see their score and the right answers once they've answered.")}
      </AppText>
      {questions.map((q, i) => (
        <View key={i} style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: line }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText style={{ flex: 1, fontSize: 14, lineHeight: 19, fontWeight: "700" }}>{t("mobile.edu.work.questionHeading", "Question {n}", { n: t.number(i + 1) })}</AppText>
            {questions.length > 1 ? (
              <IconButton
                icon="delete-outline"
                label={t("mobile.edu.work.removeQuestion", "Remove question {n}", { n: t.number(i + 1) })}
                disabled={busy}
                onPress={() => setQuestions((prev) => prev.filter((_, k) => k !== i))}
              />
            ) : null}
          </View>
          <TextField
            label={t("mobile.edu.work.questionLabel", "Question")}
            value={q.question}
            onChangeText={(v) => setQ(i, { question: v.slice(0, limits.questionMax) })}
            multiline
            editable={!busy}
            placeholder={t("mobile.edu.work.questionPlaceholder", "e.g. What is 3 × 4?")}
          />
          {q.options.map((o, j) => (
            <View key={j} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <Pressable
                onPress={() => setQ(i, { answer: j })}
                disabled={busy}
                hitSlop={8}
                accessibilityRole="radio"
                accessibilityState={{ checked: q.answer === j }}
                accessibilityLabel={t("mobile.edu.work.markRight", "Option {n} is the right answer", { n: t.number(j + 1) })}
                style={{ padding: 6 }}
              >
                <Icon name={q.answer === j ? "check-circle" : "radio-button-unchecked"} size={22} color={q.answer === j ? statusColors.success : colors.textMuted} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <TextField
                  label={t("mobile.edu.work.optionLabel", "Option {n}", { n: t.number(j + 1) })}
                  value={o}
                  onChangeText={(v) => setQ(i, { options: q.options.map((x, k) => (k === j ? v.slice(0, limits.optionMax) : x)) })}
                  editable={!busy}
                />
              </View>
              {q.options.length > limits.optionsMin ? (
                <IconButton
                  icon="close"
                  label={t("mobile.edu.work.removeOption", "Remove option {n}", { n: t.number(j + 1) })}
                  disabled={busy}
                  onPress={() =>
                    setQ(i, {
                      options: q.options.filter((_, k) => k !== j),
                      answer: q.answer === null || q.answer === j ? null : q.answer > j ? q.answer - 1 : q.answer,
                    })
                  }
                />
              ) : null}
            </View>
          ))}
          {q.options.length < limits.optionsMax ? (
            <View style={{ flexDirection: "row" }}>
              <Button title={t("mobile.edu.work.addOption", "Add an option")} icon="add" variant="ghost" size="xs" disabled={busy} onPress={() => setQ(i, { options: [...q.options, ""] })} />
            </View>
          ) : null}
        </View>
      ))}
      {questions.length < limits.questionsMax ? (
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.edu.work.addQuestion", "Add a question")} icon="add" variant="secondary" size="sm" disabled={busy} onPress={() => setQuestions((prev) => [...prev, blankQuestion()])} />
        </View>
      ) : null}
    </View>
  );
}

/* ── teacher: the work handed in ────────────────────────────── */

/** Every enrolled learner's work on one assignment, with marking. */
export function SubmissionsPanel({ slug, a, limits }: { slug: string; a: Ed.Assignment; limits: Ed.AssignmentLimits }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const q = useSubmissions(slug, a.id);
  const { open, opening } = useOpenSubmission(slug);

  if (!q.data) {
    return q.isError ? (
      <View style={{ gap: spacing.sm }}>
        <AppText style={{ fontSize: 13.5, lineHeight: 19, color: colors.danger }}>{errorMessage(q.error)}</AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.edu.work.retry", "Try again")} variant="secondary" size="xs" onPress={() => void q.refetch()} />
        </View>
      </View>
    ) : (
      <View style={{ gap: spacing.sm }} accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
        <SkeletonRow />
        <SkeletonRow />
      </View>
    );
  }
  const learners = q.data.learners;
  if (!learners.length) {
    return (
      <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
        {t("mobile.edu.work.noStudents", "No students are enrolled yet.")}
      </AppText>
    );
  }
  // Waiting for a mark first, then not handed in, then marked.
  const rank = (s: Ed.Submission | null) => (s ? (s.status === "SUBMITTED" ? 0 : 2) : 1);
  const sorted = [...learners].sort((x, y) => rank(x.submission) - rank(y.submission));
  const line = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;
  return (
    <View>
      {sorted.map((l, i) => (
        <View key={l.enrollmentId} style={{ gap: spacing.sm, paddingVertical: spacing.md, borderTopWidth: i ? 1 : 0, borderTopColor: line }}>
          <View style={{ gap: 2 }}>
            <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700" }} numberOfLines={2}>
              {l.childAge !== null ? t("mobile.edu.work.childName", "{name}, {age}", { name: l.name, age: t.number(l.childAge) }) : l.name}
            </AppText>
            {l.parent ? (
              <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                {t("mobile.edu.work.parent", "Parent: {name}", { name: l.parent.name })}
              </AppText>
            ) : null}
          </View>
          {l.submission ? (
            <HandedIn slug={slug} a={a} sub={l.submission} limits={limits} opening={opening === l.submission.id} onOpen={() => void open(l.submission!.id)} />
          ) : (
            <View style={{ flexDirection: "row" }}>
              <StatusPill
                label={a.dueAt && new Date(a.dueAt).getTime() < Date.now() ? t("mobile.edu.work.missed", "Not handed in") : t("mobile.edu.work.notYet", "Not yet")}
                color={statusColors.neutral}
              />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function HandedIn({ slug, a, sub, limits, opening, onOpen }: { slug: string; a: Ed.Assignment; sub: Ed.Submission; limits: Ed.AssignmentLimits; opening: boolean; onOpen: () => void }) {
  const { spacing } = useTheme();
  const t = useT();
  const [marking, setMarking] = useState(false);
  const [more, setMore] = useState(false);
  const quiz = a.kind === "QUIZ";
  const long = (sub.text?.length ?? 0) > 400;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
        {quiz ? <StatusPill label={t("mobile.edu.work.answered", "Answered")} color={statusColors.success} /> : <WorkPills sub={sub} />}
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {timeAgo(sub.submittedAt)}
        </AppText>
      </View>
      {quiz ? (
        <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "700" }}>
          {t("mobile.edu.work.quizScore", "{score} of {max} right", { score: t.number(sub.score ?? 0), max: t.number(a.questions?.length ?? a.maxPoints ?? 0) })}
        </AppText>
      ) : null}
      {sub.text ? (
        <View style={{ gap: 4 }}>
          <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }} numberOfLines={long && !more ? 6 : undefined}>
            {sub.text}
          </AppText>
          {long ? (
            <View style={{ flexDirection: "row" }}>
              <Button title={more ? t("mobile.edu.work.showLess", "Show less") : t("mobile.edu.work.showAll", "Show all")} variant="ghost" size="xs" onPress={() => setMore((x) => !x)} />
            </View>
          ) : null}
        </View>
      ) : null}
      {sub.file ? <FileLine name={sub.file.name} mime={sub.file.mime} bytes={sub.file.bytes} opening={opening} onOpen={onOpen} /> : null}
      {!quiz ? (
        marking ? (
          <MarkForm slug={slug} a={a} sub={sub} limits={limits} onDone={() => setMarking(false)} />
        ) : (
          <>
            {sub.status === "REVIEWED" ? (
              <>
                {sub.score !== null && a.maxPoints ? (
                  <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "700" }}>
                    {t("mobile.edu.work.points", "{score} of {max} points", { score: t.number(sub.score), max: t.number(a.maxPoints) })}
                  </AppText>
                ) : null}
                {sub.feedback ? <Feedback text={sub.feedback} /> : null}
              </>
            ) : null}
            <View style={{ flexDirection: "row" }}>
              <Button
                title={sub.status === "REVIEWED" ? t("mobile.edu.work.changeMark", "Change the mark") : t("mobile.edu.work.mark", "Mark")}
                icon="edit-note"
                variant={sub.status === "REVIEWED" ? "secondary" : "primary"}
                size="xs"
                onPress={() => setMarking(true)}
              />
            </View>
          </>
        )
      ) : null}
    </View>
  );
}

function MarkForm({ slug, a, sub, limits, onDone }: { slug: string; a: Ed.Assignment; sub: Ed.Submission; limits: Ed.AssignmentLimits; onDone: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const review = useReviewSubmission(slug, a.id);
  const [score, setScore] = useState(sub.score !== null ? String(sub.score) : "");
  const [feedback, setFeedback] = useState(sub.feedback ?? "");
  const [error, setError] = useState<string | null>(null);
  const max = a.maxPoints;
  const scoreNum = score.trim() ? Number(score.trim()) : null;
  const tFeedback = feedback.trim();
  const blocker =
    max && scoreNum !== null && (!Number.isInteger(scoreNum) || scoreNum < 0 || scoreNum > max)
      ? t("mobile.edu.work.scoreRange", "Give from 0 to {max} points.", { max: t.number(max) })
      : scoreNum === null && !tFeedback
        ? max
          ? t("mobile.edu.work.needMark", "Give points or write feedback.")
          : t("mobile.edu.work.needFeedback", "Write your feedback.")
        : null;
  const save = () => {
    if (blocker || review.isPending) return;
    setError(null);
    review.mutate(
      { submissionId: sub.id, body: { ...(max ? { score: scoreNum } : {}), feedback: tFeedback || null } },
      {
        onSuccess: () => {
          toast(t("mobile.edu.work.markSaved", "Marked. They've been told."), "success");
          onDone();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };
  return (
    <View style={{ gap: spacing.sm }}>
      {max ? (
        <TextField
          label={t("mobile.edu.work.scoreLabel", "Points (out of {max})", { max: t.number(max) })}
          value={score}
          onChangeText={(v) => setScore(v.replace(/[^0-9]/g, "").slice(0, 4))}
          keyboardType="number-pad"
          editable={!review.isPending}
        />
      ) : null}
      <TextField
        label={t("mobile.edu.work.feedbackLabel", "Feedback")}
        value={feedback}
        onChangeText={(v) => setFeedback(v.slice(0, limits.feedbackMax))}
        multiline
        editable={!review.isPending}
        placeholder={t("mobile.edu.work.feedbackPlaceholder", "What went well, what to work on")}
        style={{ minHeight: 72 }}
      />
      {error || blocker ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: error ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
          {error ?? blocker}
        </AppText>
      ) : (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {t("mobile.edu.work.markHint", "Once marked, the work can't be changed.")}
        </AppText>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={t("mobile.edu.materials.save", "Save")} icon="check" size="sm" loading={review.isPending} disabled={!!blocker} onPress={save} />
        <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={review.isPending} onPress={onDone} />
      </View>
    </View>
  );
}
