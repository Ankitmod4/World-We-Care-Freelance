/**
 * Manage your course (verified teachers):
 *   GET   /api/user/education/courses/[id]                → { item } (with reviewNote)
 *   POST  …/submit · POST …/archive { archived } · DELETE …/[id]
 *   POST  …/sessions · PATCH …/sessions/[sid] · POST …/sessions/[sid] { action: "cancel", reason? }
 *   GET   …/roster · POST …/roster/[enrollmentId] { reason? }
 *
 * Top to bottom: where the course stands (status, the team's note, what
 * happens next), its actions (view, edit, send for review, archive or put
 * back, delete a draft), the classes (add, change, cancel), and the students.
 * A child on the roster shows their age and parent; the teacher can message
 * the parent, never the child (children have no account).
 * Each class shows how students join (its broadcast and/or meeting link,
 * set in the class form) with "Join class" to test it any time, and
 * "Attendance": who joined out of how many are enrolled
 * (GET …/sessions/[sid]/attendance).
 * Which actions show comes from `item.me` and the status; the server decides.
 * "Learning material" opens the materials page (add files and links);
 * "Assignments and quizzes" opens the assignments page (set and mark work).
 * Each class links to its class page (chat, questions, recordings), and
 * "How it's going" shows the course's performance (loaded when opened).
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { CavalryNotice } from "@/features/cavalry";
import {
  AttendancePanel,
  COURSE_LIMITS,
  BookingCourseCard,
  CurriculumLink,
  PerformanceCard,
  StudentProgressCard,
  COURSE_STATUS,
  ClassActionBar,
  ClassroomPanel,
  SessionForm,
  SessionRow,
  eduRoutes,
  hasClassroom,
  useTeacherStart,
  useArchiveCourse,
  useCancelSession,
  useCourse,
  useDeleteCourse,
  useRemoveStudent,
  useRoster,
  useSubmitCourse,
} from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, GroupHeading, Icon, IconButton, ListRow, LoadingView, Page, StatusPill, promptText, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/education/teach" as Href));
const openDm = (userId: string, name: string) => router.push({ pathname: "/messages/[userId]", params: { userId, name } });

export default function ManageCourseScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const q = useCourse(id);
  const title = t("mobile.edu.manage", "Manage course");

  if (!q.data) {
    const missing = !id || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.edu.missingTitle", "This course isn't here")}
            message={t("mobile.edu.missingManage", "It may have been deleted.")}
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

  const item = q.data;
  if (!item.me.isTeacher) {
    return (
      <Page area="library" title={title} back onBack={goBack}>
        <EmptyState
          emoji="🔒"
          title={t("mobile.edu.notYourCourse", "This isn't your course")}
          message={t("mobile.edu.notYourCourseMessage", "Only its teacher can manage it.")}
          actionLabel={t("mobile.edu.openCourse", "Open the course")}
          onAction={() => router.replace({ pathname: "/education/courses/[slug]", params: { slug: item.slug } } as Href)}
        />
      </Page>
    );
  }

  return (
    <Page
      area="library"
      title={title}
      back
      onBack={goBack}
      right={<IconButton icon="visibility" label={t("mobile.edu.viewAsStudent", "See the course page")} tone="glass" onPress={() => eduRoutes.course(item.slug)} />}
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      <StatusCard item={item} />
      <Actions item={item} />
      {item.status === "PUBLISHED" || item.status === "ARCHIVED" ? <PerformanceCard courseId={item.id} paid={item.priceCents > 0} /> : null}
      <BookingCourseCard item={item} />
      <CurriculumLink item={item} />
      <MaterialsLink item={item} />
      <ClassesSection item={item} />
      <Roster item={item} />
      {item.status === "PUBLISHED" || item.status === "ARCHIVED" ? <StudentProgressCard courseId={item.id} /> : null}
    </Page>
  );
}

/** Status, title, the team's note and what happens next. */
function StatusCard({ item }: { item: Ed.CourseDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const status = COURSE_STATUS[item.status];
  const next =
    item.status === "DRAFT"
      ? t("mobile.edu.nextDraft", "Only you can see it. Add your classes, then send it for review.")
      : item.status === "PENDING"
        ? t("mobile.edu.nextPending", "The Education team is reviewing it. We'll tell you when it's published or needs changes.")
        : item.status === "PUBLISHED"
          ? t("mobile.edu.nextPublished", "It's on the catalogue. Enrolled students are told when you add, move or cancel a class.")
          : item.status === "REJECTED"
            ? t("mobile.edu.nextRejected", "Make the changes the team asked for, then send it for review again.")
            : item.status === "ARCHIVED"
              ? t("mobile.edu.nextArchived", "It's off the catalogue and isn't taking new students. Enrolled students can still see it.")
              : t("mobile.edu.nextRemoved", "The Education team took it down. It can't be changed.");

  return (
    <View style={{ gap: spacing.md }}>
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.sm }]}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <StatusPill label={t.msg(status.label)} color={status.color} />
          <StatusPill
            label={t.plural("mobile.edu.studentCount", item.enrollmentCount, { one: "{count} student", other: "{count} students" })}
            color={statusColors.neutral}
          />
        </View>
        <AppText accessibilityRole="header" style={{ fontSize: 19, lineHeight: 25, fontWeight: "700" }}>
          {item.title}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {next}
        </AppText>
      </View>
      {item.reviewNote ? (
        <CavalryNotice
          tone={item.status === "REJECTED" || item.status === "REMOVED" ? "danger" : "neutral"}
          icon="info-outline"
          title={t("mobile.edu.reviewNoteTitle", "Note from the Education team")}
        >
          {item.reviewNote}
        </CavalryNotice>
      ) : null}
    </View>
  );
}

/** Edit, send for review, archive or put back, delete a draft. */
function Actions({ item }: { item: Ed.CourseDetail }) {
  const { spacing } = useTheme();
  const t = useT();
  const submit = useSubmitCourse(item.id);
  const archive = useArchiveCourse(item.id);
  const del = useDeleteCourse(item.id);
  const scheduled = item.sessions.filter((s) => s.status === "SCHEDULED").length || (item.bookable || item.pacing === "SELF_PACED" ? 1 : 0);
  const canDelete = (item.status === "DRAFT" || item.status === "REJECTED") && !item.publishedAt && item.enrollmentCount === 0;

  const send = async () => {
    const ok = await confirmAction({
      title: t("mobile.edu.submitTitle", "Send for review?"),
      message: scheduled
        ? t("mobile.edu.submitMessage", "The Education team will check it before it goes on the catalogue. You can keep adding classes meanwhile.")
        : t("mobile.edu.submitNoClasses", "It has no classes yet. You can still send it, but students like to see when the classes are."),
      confirmText: t("mobile.edu.submit", "Send for review"),
    });
    if (!ok) return;
    submit.mutate(undefined, {
      onSuccess: () => toast(t("mobile.edu.submitted", "Sent. We'll tell you when the team has looked at it."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  const toggleArchive = async (archived: boolean) => {
    if (archived) {
      const ok = await confirmAction({
        title: t("mobile.edu.archiveTitle", "Archive this course?"),
        message: t("mobile.edu.archiveMessage", "It comes off the catalogue and stops taking new students. Enrolled students can still see it. You can put it back later."),
        confirmText: t("mobile.edu.archive", "Archive"),
      });
      if (!ok) return;
    }
    archive.mutate(archived, {
      onSuccess: () => toast(archived ? t("mobile.edu.archived", "Course archived.") : t("mobile.edu.unarchived", "Course is back on the catalogue."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  const remove = async () => {
    const ok = await confirmAction({
      title: t("mobile.edu.deleteTitle", "Delete this course?"),
      message: t("mobile.edu.deleteMessage", "The course and its classes are deleted for good."),
      confirmText: t("mobile.edu.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    del.mutate(undefined, {
      onSuccess: () => {
        toast(t("mobile.edu.deleted", "Course deleted."), "success");
        router.replace("/education/teach" as Href);
      },
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {item.me.canEdit ? <Button title={t("mobile.edu.edit", "Edit details")} icon="edit" variant="secondary" size="sm" onPress={() => eduRoutes.editCourse(item.id)} /> : null}
      {item.me.canSubmit ? <Button title={t("mobile.edu.submit", "Send for review")} icon="send" size="sm" loading={submit.isPending} onPress={() => void send()} /> : null}
      {item.status === "PUBLISHED" ? (
        <Button title={t("mobile.edu.archive", "Archive")} icon="archive" variant="secondary" size="sm" loading={archive.isPending} onPress={() => void toggleArchive(true)} />
      ) : null}
      {item.status === "ARCHIVED" ? (
        <Button title={t("mobile.edu.unarchive", "Put back on the catalogue")} icon="restore" variant="secondary" size="sm" loading={archive.isPending} onPress={() => void toggleArchive(false)} />
      ) : null}
      {canDelete ? <Button title={t("mobile.edu.delete", "Delete")} icon="delete-outline" variant="danger" size="sm" loading={del.isPending} onPress={() => void remove()} /> : null}
    </View>
  );
}

/** "Learning material" → the materials page; "Assignments and quizzes" → the assignments page. */
function MaterialsLink({ item }: { item: Ed.CourseDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const count = item.me.materialCount;
  return (
    <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
      <ListRow
        icon="folder-open"
        title={t("mobile.edu.materials.title", "Learning material")}
        subtitle={
          count
            ? t.plural("mobile.edu.materials.manageCount", count, { one: "{count} piece · add files and links for your students", other: "{count} pieces · add files and links for your students" })
            : t("mobile.edu.materials.manageEmpty", "Add files and links for your students")
        }
        onPress={() => eduRoutes.materials(item.slug)}
        divider
      />
      <ListRow
        icon="edit-note"
        title={t("mobile.edu.work.rowTitle", "Assignments and quizzes")}
        subtitle={t("mobile.edu.work.rowTeacher", "Set work and quizzes, and mark what comes in")}
        onPress={() => eduRoutes.assignments(item.slug)}
      />
    </View>
  );
}

/** Classes: add, change, cancel. */
function ClassesSection({ item }: { item: Ed.CourseDetail }) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const cancel = useCancelSession(item.id);
  // null = no form; "new" = adding; otherwise the id of the class being changed.
  const [form, setForm] = useState<string | null>(null);
  const editable = item.me.canEdit && item.status !== "ARCHIVED";
  const editing = form && form !== "new" ? item.sessions.find((s) => s.id === form) : undefined;
  const full = item.sessions.filter((s) => s.status !== "CANCELLED").length >= COURSE_LIMITS.sessionsMax;

  const cancelClass = async (s: Ed.Session) => {
    const reason = await promptText({
      title: t("mobile.edu.cancelClassTitle", "Cancel “{title}”?", { title: s.title }),
      message:
        item.enrollmentCount > 0
          ? t("mobile.edu.cancelClassStudents", "Your students will be told. Add a reason if you like.")
          : t("mobile.edu.cancelClassMessage", "Add a reason if you like. It shows on the course page."),
      placeholder: t("mobile.edu.cancelReasonPlaceholder", "Optional reason"),
      confirmText: t("mobile.edu.cancelClass", "Cancel class"),
      destructive: true,
      multiline: true,
      maxLength: COURSE_LIMITS.cancelReasonMax,
    });
    if (reason === null) return;
    cancel.mutate(
      { sessionId: s.id, reason: reason.trim() || undefined },
      {
        onSuccess: () => toast(t("mobile.edu.classCancelled", "Class cancelled."), "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  const upcoming = item.sessions.filter((s) => s.status === "SCHEDULED");
  const earlier = item.sessions.filter((s) => s.status !== "SCHEDULED");

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <GroupHeading label={t("mobile.edu.classes", "Classes")} count={item.sessionCount || undefined} />
        </View>
        {editable && form === null && !full ? <Button title={t("mobile.edu.addClass", "Add a class")} icon="add" variant="ghost" size="sm" onPress={() => setForm("new")} /> : null}
      </View>

      {form === "new" ? <SessionForm course={item} onDone={() => setForm(null)} /> : null}
      {editing ? <SessionForm key={editing.id} course={item} editing={editing} onDone={() => setForm(null)} /> : null}

      {upcoming.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          {upcoming.map((s, i) => (
            <SessionRow
              key={s.id}
              session={s}
              timezone={item.timezone}
              divider={i < upcoming.length - 1}
              footer={hasClassroom(s) ? <ClassroomPanel courseId={item.id} session={s} isTeacher hideJoin /> : undefined}
                below={<ClassActions item={item} session={s} />}
              trailing={
                editable ? (
                  <View style={{ flexDirection: "row", gap: spacing.xs }}>
                    <ClassAction icon="edit" label={t("mobile.edu.editClassA11y", "Change {title}", { title: s.title })} disabled={form !== null} onPress={() => setForm(s.id)} />
                    <ClassAction icon="event-busy" label={t("mobile.edu.cancelClassA11y", "Cancel {title}", { title: s.title })} disabled={cancel.isPending} onPress={() => void cancelClass(s)} />
                  </View>
                ) : undefined
              }
            />
          ))}
        </View>
      ) : form === "new" ? null : (
        <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, padding: spacing.md + 2 }]}>
          <Icon name="event" size={22} color={colors.textMuted} />
          <AppText variant="caption" tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
            {editable ? t("mobile.edu.noClassesTeacher", "No classes coming up. Add one so students know when to show up.") : t("mobile.edu.noUpcoming", "No classes coming up right now.")}
          </AppText>
        </View>
      )}

      {earlier.length ? (
        <>
          <GroupHeading label={t("mobile.edu.earlierClasses", "Earlier and cancelled")} />
          <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
            {earlier.map((s, i) => (
              <SessionRow
                key={s.id}
                session={s}
                timezone={item.timezone}
                divider={i < earlier.length - 1}
                compact
                footer={s.status !== "CANCELLED" && hasClassroom(s) ? <ClassroomPanel courseId={item.id} session={s} isTeacher hideJoin /> : undefined}
                below={s.status === "CANCELLED" ? undefined : <ClassActions item={item} session={s} />}
              />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** Under a class, full width: Start class (or Open studio / Open meeting), Attendance, Class page; and who joined. */
function ClassActions({ item, session: s }: { item: Ed.CourseDetail; session: Ed.Session }) {
  const { spacing } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const start = useTeacherStart(item.id, s);
  return (
    <View style={{ gap: spacing.sm }}>
      <ClassActionBar
        actions={[
          ...(start ? [{ key: "start", primary: true, ...start }] : []),
          {
            key: "attendance",
            icon: "groups" as const,
            label: open ? t("mobile.edu.class.hideAttendance", "Hide attendance") : t("mobile.edu.class.attendance", "Attendance"),
            onPress: () => setOpen((o) => !o),
            a11y: t("mobile.edu.class.attendanceA11y", "Who joined {title}", { title: s.title }),
            expanded: open,
          },
          {
            key: "page",
            icon: "forum" as const,
            label: t("mobile.edu.classPage.open", "Class page"),
            onPress: () => eduRoutes.classPage(item.slug, s.id),
            a11y: t("mobile.edu.classPage.openA11y", "Open the class page for {title}: chat, questions and recordings", { title: s.title }),
          },
        ]}
      />
      {open ? <AttendancePanel courseId={item.id} sessionId={s.id} /> : null}
    </View>
  );
}

function ClassAction({ icon, label, onPress, disabled }: { icon: "edit" | "event-busy"; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({ padding: 6, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={19} color={colors.textMuted} />
    </Pressable>
  );
}

/** The students on the course: remove one (they're told, with your reason). */
function Roster({ item }: { item: Ed.CourseDetail }) {
  const { colors, spacing, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const roster = useRoster(item.id);
  const remove = useRemoveStudent(item.id);
  const students = roster.data ?? [];
  const active = students.filter((s) => s.status === "ACTIVE");
  const removed = students.filter((s) => s.status !== "ACTIVE");
  const list = [...active, ...removed];

  const kick = async (s: Ed.RosterStudent) => {
    const reason = await promptText({
      title: t("mobile.edu.removeStudentTitle", "Remove {name}?", { name: s.name }),
      message: s.parent
        ? t("mobile.edu.family.removeChildMessage", "{parent}, their parent, will be told {name} is no longer on the course. Add a reason if you like.", {
            parent: s.parent.name,
            name: s.name,
          })
        : t("mobile.edu.removeStudentMessage", "They'll be told they're no longer on the course. Add a reason if you like."),
      placeholder: t("mobile.edu.removeReasonPlaceholder", "Optional reason"),
      confirmText: t("mobile.edu.removeStudent", "Remove"),
      destructive: true,
      multiline: true,
      maxLength: COURSE_LIMITS.removeReasonMax,
    });
    if (reason === null) return;
    remove.mutate(
      { enrollmentId: s.id, reason: reason.trim() || undefined },
      {
        onSuccess: () => toast(t("mobile.edu.studentRemoved", "{name} was removed from the course.", { name: s.name }), "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.students", "Students")} count={roster.data ? active.length : undefined} />
      {roster.isPending ? (
        <LoadingView />
      ) : roster.isError ? (
        <ErrorView error={roster.error} onRetry={() => void roster.refetch()} />
      ) : list.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          {list.map((s, i) => {
            const gone = s.status !== "ACTIVE";
            const parent = s.parent;
            const child = parent
              ? [
                  s.childAge !== null
                    ? t("mobile.edu.family.childAge", "Child, age {age}", { age: t.number(s.childAge) })
                    : t("mobile.edu.family.child", "Child"),
                  t("mobile.edu.family.parentLabel", "parent: {name}", { name: parent.name }),
                ].join(" · ")
              : null;
            return (
              <View
                key={s.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.md,
                  paddingVertical: spacing.md - 2,
                  borderBottomWidth: i < list.length - 1 ? 1 : 0,
                  borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
                  opacity: gone ? 0.6 : 1,
                }}
              >
                <Pressable
                  onPress={() => router.push({ pathname: "/u/[id]", params: { id: parent ? parent.id : s.studentId } })}
                  accessibilityRole="link"
                  accessibilityLabel={
                    parent
                      ? t("mobile.edu.family.openParent", "{name}, {details}. Open their parent's profile", { name: s.name, details: child ?? "" })
                      : t("mobile.edu.openStudent", "Open {name}'s profile", { name: s.name })
                  }
                  style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
                >
                  <Avatar uri={s.avatarUrl} name={s.name} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }} numberOfLines={1}>
                      {s.name}
                    </AppText>
                    {child ? (
                      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }} numberOfLines={2}>
                        {child}
                      </AppText>
                    ) : null}
                    <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }} numberOfLines={2}>
                      {gone
                        ? [t("mobile.edu.studentRemovedLabel", "Removed"), s.removedReason].filter(Boolean).join(" · ")
                        : t("mobile.edu.enrolledAgo", "Enrolled {ago}", { ago: timeAgo(s.enrolledAt) })}
                    </AppText>
                  </View>
                </Pressable>
                {gone ? null : (
                  <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
                    {parent ? (
                      <Button
                        title={t("mobile.edu.family.messageParent", "Message parent")}
                        icon="chat-bubble-outline"
                        variant="secondary"
                        size="xs"
                        onPress={() => openDm(parent.id, parent.name)}
                        accessibilityLabel={t("mobile.edu.family.messageParentA11y", "Message {parent}, {name}'s parent", { parent: parent.name, name: s.name })}
                      />
                    ) : null}
                    <Button
                      title={t("mobile.edu.removeStudent", "Remove")}
                      variant="secondary"
                      size="xs"
                      disabled={remove.isPending}
                      onPress={() => void kick(s)}
                      accessibilityLabel={t("mobile.edu.removeStudentA11y", "Remove {name} from the course", { name: s.name })}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {item.status === "PUBLISHED" ? t("mobile.edu.noStudentsYet", "Nobody has enrolled yet.") : t("mobile.edu.noStudentsUnpublished", "Students can enrol once the course is published.")}
        </AppText>
      )}
    </View>
  );
}
