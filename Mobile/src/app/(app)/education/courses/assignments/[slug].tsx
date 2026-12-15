/**
 * A course's assignments and quizzes: GET /api/user/education/courses/[slugOrId]/assignments
 * → { role, course, limits, items }. Only the teacher and enrolled learners
 * (or their parent) get in; anyone else gets a 403 and a note.
 *
 * Learners: "To do" (anything someone on the account hasn't handed in yet)
 * and "Done". Each card holds one block per learner on the account (the
 * member and/or children): answer a quiz once and see the score and right
 * answers, or hand in written work (text and/or a file) and hand it in again
 * until the teacher marks it.
 *
 * The teacher: set an assignment or a quiz, change or delete each one, and
 * open "Work handed in" to see every student's work and mark it.
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { AssignmentForm, AssignmentHead, Instructions, LearnerWork, SubmissionsPanel, useAssignments, useCourse, useDeleteAssignment } from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, IconButton, LoadingView, Page, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

type FormState = null | { kind: Ed.AssignmentKind; editing?: Ed.Assignment };

export default function AssignmentsScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const q = useAssignments(slug);
  const title = t("mobile.edu.work.title", "Assignments");
  const goBack = () => (router.canGoBack() ? router.back() : slug ? router.replace({ pathname: "/education/courses/[slug]", params: { slug } } as Href) : router.replace("/education" as Href));

  if (!q.data) {
    const forbidden = isApiError(q.error) && q.error.status === 403;
    const missing = !slug || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {forbidden ? (
          <EmptyState
            emoji="🔒"
            title={t("mobile.edu.materials.forbiddenTitle", "Not open to you")}
            message={t("mobile.edu.work.forbidden", "Assignments are for the course's teacher and enrolled students.")}
            actionLabel={t("mobile.edu.openCourse", "Open the course")}
            onAction={() => router.replace({ pathname: "/education/courses/[slug]", params: { slug } } as Href)}
          />
        ) : missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.edu.missingTitle", "This course isn't here")}
            message={t("mobile.edu.missingMessage", "It may have been archived or taken down.")}
            actionLabel={t("mobile.edu.back", "Go back")}
            onAction={goBack}
          />
        ) : q.isPending ? (
          <LoadingView />
        ) : (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Page>
    );
  }

  return (
    <Page area="library" title={title} subtitle={q.data.course.title} back onBack={goBack} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.data.role === "teacher" ? <TeacherView slug={slug} data={q.data} /> : <LearnerView slug={slug} data={q.data} />}
    </Page>
  );
}

/* ── learner ────────────────────────────────────────────────── */

function LearnerView({ slug, data }: { slug: string; data: Ed.AssignmentsResponse }) {
  const { spacing } = useTheme();
  const t = useT();
  if (!data.items.length) {
    return (
      <EmptyState
        emoji="📝"
        title={t("mobile.edu.work.emptyTitle", "No assignments yet")}
        message={t("mobile.edu.work.emptyLearner", "When the teacher sets an assignment or a quiz, it shows here and we'll tell you.")}
      />
    );
  }
  const open = (a: Ed.Assignment) => (a.mine ?? []).some((m) => !m.submission);
  const todo = data.items.filter(open);
  const done = data.items.filter((a) => !open(a));
  const card = (a: Ed.Assignment) => <LearnerCard key={a.id} slug={slug} a={a} limits={data.limits} />;
  return (
    <>
      {todo.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.work.todo", "To do")} count={todo.length} />
          {todo.map(card)}
        </View>
      ) : null}
      {done.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.work.done", "Done")} count={done.length} />
          {done.map(card)}
        </View>
      ) : null}
    </>
  );
}

function LearnerCard({ slug, a, limits }: { slug: string; a: Ed.Assignment; limits: Ed.AssignmentLimits }) {
  const { colors, spacing, scheme } = useTheme();
  const card = useCardLook();
  const mine = a.mine ?? [];
  const line = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;
  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <AssignmentHead a={a} />
      <Instructions text={a.instructions} />
      {mine.map((row) => (
        <View key={row.learnerKey} style={{ borderTopWidth: 1, borderTopColor: line, paddingTop: spacing.md }}>
          <LearnerWork slug={slug} a={a} row={row} limits={limits} showName={mine.length > 1} />
        </View>
      ))}
    </View>
  );
}

/* ── teacher ────────────────────────────────────────────────── */

function TeacherView({ slug, data }: { slug: string; data: Ed.AssignmentsResponse }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const course = useCourse(slug);
  const sessions = course.data?.sessions ?? [];
  const [form, setForm] = useState<FormState>(null);
  const used = data.items.length;
  const full = used >= data.limits.perCourse;
  const adding = form && !form.editing ? form : null;

  return (
    <>
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <View style={{ gap: 2 }}>
          <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
            {t("mobile.edu.work.setHeading", "Set work for your students")}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {full
              ? t("mobile.edu.work.full", "{used} of {max} used. Delete one to set another.", { used: t.number(used), max: t.number(data.limits.perCourse) })
              : t("mobile.edu.work.used", "{used} of {max} used. Enrolled students are told about each new one.", { used: t.number(used), max: t.number(data.limits.perCourse) })}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button
            title={t("mobile.edu.work.newAssignment", "New assignment")}
            icon="edit-note"
            variant="secondary"
            size="sm"
            disabled={full || form !== null}
            onPress={() => setForm({ kind: "ASSIGNMENT" })}
          />
          <Button title={t("mobile.edu.work.newQuiz", "New quiz")} icon="poll" variant="secondary" size="sm" disabled={full || form !== null} onPress={() => setForm({ kind: "QUIZ" })} />
        </View>
      </View>

      {adding ? <AssignmentForm key={adding.kind} slug={slug} limits={data.limits} sessions={sessions} kind={adding.kind} onDone={() => setForm(null)} /> : null}

      {data.items.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.work.setSoFar", "Set so far")} count={data.items.length} />
          {data.items.map((a) =>
            form?.editing?.id === a.id ? (
              <AssignmentForm key={a.id} slug={slug} limits={data.limits} sessions={sessions} kind={a.kind} editing={a} onDone={() => setForm(null)} />
            ) : (
              <TeacherCard key={a.id} slug={slug} a={a} limits={data.limits} busy={form !== null} onEdit={() => setForm({ kind: a.kind, editing: a })} />
            ),
          )}
        </View>
      ) : !adding ? (
        <EmptyState
          emoji="📝"
          title={t("mobile.edu.work.emptyTitle", "No assignments yet")}
          message={t("mobile.edu.work.emptyTeacher", "Set written work to mark, or a quick quiz that marks itself.")}
        />
      ) : null}
    </>
  );
}

function TeacherCard({ slug, a, limits, busy, onEdit }: { slug: string; a: Ed.Assignment; limits: Ed.AssignmentLimits; busy: boolean; onEdit: () => void }) {
  const { colors, spacing, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const remove = useDeleteAssignment(slug);
  const [open, setOpen] = useState(false);
  const counts = a.counts ?? { learners: 0, submitted: 0, reviewed: 0 };
  const quiz = a.kind === "QUIZ";

  const drop = async () => {
    const ok = await confirmAction({
      title: t("mobile.edu.work.deleteTitle", "Delete “{title}”?", { title: a.title }),
      message: counts.submitted
        ? t.plural("mobile.edu.work.deleteWithWork", counts.submitted, {
            one: "The work {count} student handed in goes too. This can't be undone.",
            other: "The work {count} students handed in goes too. This can't be undone.",
          })
        : t("mobile.edu.work.deleteMessage", "Your students won't see it any more. This can't be undone."),
      confirmText: t("mobile.edu.work.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(a.id, {
      onSuccess: () => toast(t("mobile.edu.work.deleted", "Deleted."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  const summary = quiz
    ? t("mobile.edu.work.quizCounts", "{submitted} of {learners} answered", { submitted: t.number(counts.submitted), learners: t.number(counts.learners) })
    : t("mobile.edu.work.counts", "{submitted} of {learners} handed in · {reviewed} marked", {
        submitted: t.number(counts.submitted),
        learners: t.number(counts.learners),
        reviewed: t.number(counts.reviewed),
      });
  const waiting = quiz ? 0 : counts.submitted - counts.reviewed;

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        <View style={{ flex: 1 }}>
          <AssignmentHead a={a} />
        </View>
        <View style={{ flexDirection: "row", marginTop: -6, marginRight: -6 }}>
          <IconButton icon="edit" label={t("mobile.edu.work.edit", "Change “{title}”", { title: a.title })} disabled={busy || remove.isPending} onPress={onEdit} />
          <IconButton icon="delete-outline" label={t("mobile.edu.work.deleteA11y", "Delete “{title}”", { title: a.title })} disabled={busy || remove.isPending} onPress={() => void drop()} />
        </View>
      </View>
      <Instructions text={a.instructions} lines={4} />
      <View style={{ gap: 2 }}>
        <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{summary}</AppText>
        {waiting > 0 ? (
          <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.accent }}>
            {t.plural("mobile.edu.work.waiting", waiting, { one: "{count} waiting for your mark", other: "{count} waiting for your mark" })}
          </AppText>
        ) : null}
      </View>
      <View style={{ flexDirection: "row" }}>
        <Button
          title={open ? t("mobile.edu.work.hideWork", "Hide the work") : t("mobile.edu.work.seeWork", "Work handed in")}
          icon={open ? "expand-less" : "expand-more"}
          variant="secondary"
          size="sm"
          onPress={() => setOpen((x) => !x)}
        />
      </View>
      {open ? (
        <View style={{ borderTopWidth: 1, borderTopColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border }}>
          <SubmissionsPanel slug={slug} a={a} limits={limits} />
        </View>
      ) : null}
    </View>
  );
}
