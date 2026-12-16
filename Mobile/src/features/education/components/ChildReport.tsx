/**
 * A child's homeschooling plan and learning report (their parent):
 * GET /api/user/education/students/[id]/report → ChildReport,
 * PUT …/plan (LearningPlanInput) → ChildReport.
 *
 * Top to bottom: the plan (goals, subjects, hours a week, notes) with a form
 * to write or change it; hours of class in the next 7 days against the
 * plan; each course with its progress; next classes; recent attendance; and
 * assignments with their state (to do, handed in, marked, missed).
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { errorMessage } from "@/lib/api";
import { msg, useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, ProgressBar, SkeletonRow, StatusPill, TextField, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useChildReport, useSavePlan } from "../api";
import { classDay, durationLabel } from "../format";
import { ENROLLMENT_STATUS, ProgressBlock } from "./Progress";
import { ShareRow } from "./MyPlan";
import { ChildConsents } from "./ChildConsents";

/** Same paths as `eduRoutes` (kept here to avoid importing the feature index). */
const eduRoute = {
  course: (slug: string) => router.push({ pathname: "/education/courses/[slug]", params: { slug } } as Href),
  assignments: (slug: string) => router.push({ pathname: "/education/courses/assignments/[slug]", params: { slug } } as Href),
};

const PLAN = { goalsMax: 3000, subjectsMax: 300, notesMax: 3000, hoursMin: 1, hoursMax: 60 } as const;
/** Rows shown before "Show all" in the attendance and assignment lists. */
const FIRST_ROWS = 5;

/** One child's card: name, then the report (loaded when opened). */
export function ChildReportCard({ child, startOpen }: { child: Ed.ChildProfile; startOpen?: boolean }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [open, setOpen] = useState(!!startOpen);
  const q = useChildReport(child.id, open);

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar name={child.name} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText accessibilityRole="header" style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }} numberOfLines={1}>
            {child.name}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
            {child.activeEnrollments
              ? t.plural("mobile.edu.family.inCoursesShort", child.activeEnrollments, { one: "In {count} course", other: "In {count} courses" })
              : t("mobile.edu.report.noCourses", "Not on a course yet")}
          </AppText>
        </View>
      </View>
      <View style={{ flexDirection: "row" }}>
        <Button
          title={open ? t("mobile.edu.report.hide", "Hide the report") : t("mobile.edu.report.show", "Plan and report")}
          icon={open ? "expand-less" : "expand-more"}
          variant="secondary"
          size="sm"
          onPress={() => setOpen((x) => !x)}
        />
      </View>
      {!open ? null : q.data ? (
        <Report childId={child.id} r={q.data} />
      ) : q.isError ? (
        <View style={{ gap: spacing.sm }}>
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {errorMessage(q.error)}
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.edu.work.retry", "Try again")} variant="secondary" size="xs" onPress={() => void q.refetch()} />
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }} accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      )}
    </View>
  );
}

function SubHeading({ label }: { label: string }) {
  const { spacing } = useTheme();
  return (
    <AppText accessibilityRole="header" style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", marginTop: spacing.xs }}>
      {label}
    </AppText>
  );
}

function Report({ childId, r }: { childId: string; r: Ed.ChildReport }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [allAttendance, setAllAttendance] = useState(false);
  const [allWork, setAllWork] = useState(false);
  const share = useSavePlan(childId);
  const line = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;
  const row = (i: number) => ({ paddingVertical: spacing.sm + 2, borderTopWidth: i ? 1 : 0, borderTopColor: line, gap: 4 }) as const;
  const plan = r.plan;
  const hasPlan = !!(plan.goals || plan.subjects || plan.hoursPerWeek || plan.notes);
  const attendance = allAttendance ? r.attendance : r.attendance.slice(0, FIRST_ROWS);
  const work = allWork ? r.assignments : r.assignments.slice(0, FIRST_ROWS);
  const ended = r.attendance.filter((a) => a.ended);
  const attended = ended.filter((a) => a.attended).length;

  return (
    <View style={{ gap: spacing.sm, borderTopWidth: 1, borderTopColor: line, paddingTop: spacing.md }}>
      {/* Plan */}
      <SubHeading label={t("mobile.edu.report.plan", "Learning plan")} />
      {editing ? (
        <PlanForm childId={childId} plan={plan} onDone={() => setEditing(false)} />
      ) : (
        <>
          {hasPlan ? (
            <View style={{ gap: spacing.sm }}>
              <PlanLine label={t("mobile.edu.report.goals", "Goals")} value={plan.goals} />
              <PlanLine label={t("mobile.edu.report.subjects", "Subjects")} value={plan.subjects} />
              <PlanLine label={t("mobile.edu.report.notes", "Notes")} value={plan.notes} />
            </View>
          ) : (
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
              {t("mobile.edu.report.noPlan", "Set goals, subjects and how many hours a week to aim for. Only you see the plan.")}
            </AppText>
          )}
          <View style={{ flexDirection: "row" }}>
            <Button
              title={hasPlan ? t("mobile.edu.report.editPlan", "Change the plan") : t("mobile.edu.report.writePlan", "Write a plan")}
              icon="edit-note"
              variant="secondary"
              size="xs"
              onPress={() => setEditing(true)}
            />
          </View>
          {hasPlan ? (
            <ShareRow
              value={!!plan.shared}
              disabled={share.isPending}
              label={t("mobile.edu.report.share", "Let this child's teachers see the plan")}
              hint={plan.shared ? t("mobile.edu.report.sharedNote", "Their teachers can see this plan.") : t("mobile.edu.report.privateNote", "Only you see this plan.")}
              onChange={(shared) =>
                share.mutate(
                  { shared },
                  {
                    onSuccess: () =>
                      toast(
                        shared
                          ? t("mobile.edu.report.sharedOn", "{name}'s teachers can now see the plan.", { name: r.child.name })
                          : t("mobile.edu.report.sharedOff", "The plan is private again."),
                        "success",
                      ),
                    onError: (err) => toast(errorMessage(err), "error"),
                  },
                )
              }
            />
          ) : null}
        </>
      )}

      {/* This week */}
      <SubHeading label={t("mobile.edu.report.week", "Next 7 days")} />
      <View style={{ gap: spacing.xs + 2 }}>
        <AppText style={{ fontSize: 14, lineHeight: 19 }}>
          {plan.hoursPerWeek
            ? t("mobile.edu.report.hoursOfPlan", "{hours} of class, {plan} planned", {
                hours: durationLabel(t, Math.round(r.hoursThisWeek * 60)),
                plan: durationLabel(t, plan.hoursPerWeek * 60),
              })
            : t("mobile.edu.report.hours", "{hours} of class", { hours: durationLabel(t, Math.round(r.hoursThisWeek * 60)) })}
        </AppText>
        {plan.hoursPerWeek ? (
          <ProgressBar
            value={r.hoursThisWeek / plan.hoursPerWeek}
            accessibilityLabel={t("mobile.edu.report.hoursA11y", "{hours} hours of {plan} planned", { hours: t.number(r.hoursThisWeek, { maximumFractionDigits: 1 }), plan: t.number(plan.hoursPerWeek) })}
          />
        ) : null}
      </View>

      {/* Courses */}
      <SubHeading label={t("mobile.edu.report.courses", "Courses")} />
      {r.courses.length ? (
        <View>
          {r.courses.map((c, i) => (
            <Pressable key={c.enrollmentId} onPress={() => eduRoute.course(c.course.slug)} accessibilityRole="link" style={({ pressed }) => [row(i), { gap: spacing.sm, opacity: pressed ? 0.7 : 1 }]}>
              <View style={{ gap: 2 }}>
                <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                  {c.course.title}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                  {t("mobile.edu.report.with", "With {teacher}", { teacher: c.course.teacher })}
                </AppText>
              </View>
              {c.status === "ACTIVE" && c.progress ? (
                <ProgressBlock progress={c.progress} />
              ) : (
                <View style={{ flexDirection: "row" }}>
                  <StatusPill label={t.msg(ENROLLMENT_STATUS[c.status].label)} color={ENROLLMENT_STATUS[c.status].color} />
                </View>
              )}
            </Pressable>
          ))}
        </View>
      ) : (
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
          {t("mobile.edu.report.noCoursesLong", "Enrol them from a course page under “Who is this for?”.")}
        </AppText>
      )}

      {/* Next classes */}
      {r.upcoming.length ? (
        <>
          <SubHeading label={t("mobile.edu.nextClasses", "Next classes")} />
          <View>
            {r.upcoming.map((s, i) => (
              <Pressable key={s.id} onPress={() => eduRoute.course(s.course.slug)} accessibilityRole="link" style={({ pressed }) => [row(i), { opacity: pressed ? 0.7 : 1 }]}>
                <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                  {s.title}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                  {[s.course.title, classDay(t, s.startsAt), durationLabel(t, s.durationMin)].join(" · ")}
                </AppText>
                {s.recorded ? (
                  <View style={{ flexDirection: "row" }}>
                    <StatusPill label={t("mobile.edu.rec.recorded", "Recorded")} color={statusColors.danger} />
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {/* Attendance */}
      {r.attendance.length ? (
        <>
          <SubHeading label={t("mobile.edu.report.attendance", "Attendance")} />
          {ended.length ? (
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {t.plural("mobile.edu.report.attendedOf", ended.length, { one: "Joined {attended} of {count} class", other: "Joined {attended} of the last {count} classes" }, { attended: t.number(attended) })}
            </AppText>
          ) : null}
          <View>
            {attendance.map((a, i) => (
              <View key={a.id} style={[row(i), { flexDirection: "row", alignItems: "center", gap: spacing.md }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                    {a.title}
                  </AppText>
                  <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                    {[a.course.title, classDay(t, a.startsAt)].join(" · ")}
                  </AppText>
                </View>
                <StatusPill
                  label={a.attended ? t("mobile.edu.report.joined", "Joined") : a.ended ? t("mobile.edu.report.missed", "Missed") : t("mobile.edu.report.onNow", "On now")}
                  color={a.attended ? statusColors.success : a.ended ? statusColors.danger : statusColors.gold}
                />
              </View>
            ))}
          </View>
          {r.attendance.length > FIRST_ROWS ? <ShowAll on={allAttendance} onPress={() => setAllAttendance((x) => !x)} total={r.attendance.length} /> : null}
        </>
      ) : null}

      {/* Assignments */}
      {r.assignments.length ? (
        <>
          <SubHeading label={t("mobile.edu.work.title", "Assignments")} />
          <View>
            {work.map((a, i) => {
              const state = WORK_STATE[a.state];
              const score =
                a.state === "REVIEWED" && a.score !== null
                  ? a.kind === "QUIZ"
                    ? t("mobile.edu.report.quizScore", "{score} of {max} right", { score: t.number(a.score), max: t.number(a.maxPoints ?? 0) })
                    : a.maxPoints
                      ? t("mobile.edu.work.points", "{score} of {max} points", { score: t.number(a.score), max: t.number(a.maxPoints) })
                      : null
                  : null;
              return (
                <Pressable
                  key={a.id}
                  onPress={() => eduRoute.assignments(a.course.slug)}
                  accessibilityRole="link"
                  style={({ pressed }) => [row(i), { flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                      {a.title}
                    </AppText>
                    <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                      {[
                        a.kind === "QUIZ" ? t("mobile.edu.work.kindQuiz", "Quiz") : t("mobile.edu.work.kindAssignment", "Assignment"),
                        a.course.title,
                        score ?? (a.dueAt ? t("mobile.edu.work.due", "Due {when}", { when: classDay(t, a.dueAt) }) : null),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </AppText>
                  </View>
                  <StatusPill label={t.msg(state.label)} color={state.color} />
                </Pressable>
              );
            })}
          </View>
          {r.assignments.length > FIRST_ROWS ? <ShowAll on={allWork} onPress={() => setAllWork((x) => !x)} total={r.assignments.length} /> : null}
        </>
      ) : null}

      <ChildConsents childId={childId} childName={r.child.name} />
    </View>
  );
}

const WORK_STATE = {
  TO_DO: { label: msg("mobile.edu.report.todo", "To do"), color: statusColors.gold },
  SUBMITTED: { label: msg("mobile.edu.work.handedIn", "Handed in"), color: statusColors.neutral },
  REVIEWED: { label: msg("mobile.edu.work.marked", "Marked"), color: statusColors.success },
  MISSED: { label: msg("mobile.edu.report.missedWork", "Missed"), color: statusColors.danger },
};

function ShowAll({ on, onPress, total }: { on: boolean; onPress: () => void; total: number }) {
  const t = useT();
  return (
    <View style={{ flexDirection: "row" }}>
      <Button
        title={on ? t("mobile.edu.work.showLess", "Show less") : t("mobile.edu.report.showAll", "Show all {count}", { count: t.number(total) })}
        variant="ghost"
        size="xs"
        onPress={onPress}
      />
    </View>
  );
}

function PlanLine({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View style={{ gap: 2 }}>
      <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" }}>
        {label}
      </AppText>
      <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }}>
        {value}
      </AppText>
    </View>
  );
}

function PlanForm({ childId, plan, onDone }: { childId: string; plan: Ed.LearningPlan; onDone: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const save = useSavePlan(childId);
  const [goals, setGoals] = useState(plan.goals ?? "");
  const [subjects, setSubjects] = useState(plan.subjects ?? "");
  const [hours, setHours] = useState(plan.hoursPerWeek ? String(plan.hoursPerWeek) : "");
  const [notes, setNotes] = useState(plan.notes ?? "");
  const [shared, setShared] = useState(!!plan.shared);
  const [error, setError] = useState<string | null>(null);
  const hoursNum = hours.trim() ? Number(hours.trim()) : null;
  const badHours = hoursNum !== null && (!Number.isInteger(hoursNum) || hoursNum < PLAN.hoursMin || hoursNum > PLAN.hoursMax);
  const busy = save.isPending;

  const submit = () => {
    if (badHours || busy) return;
    setError(null);
    save.mutate(
      { goals: goals.trim() || null, subjects: subjects.trim() || null, hoursPerWeek: hoursNum, notes: notes.trim() || null, shared },
      {
        onSuccess: () => {
          toast(t("mobile.edu.report.planSaved", "Plan saved."), "success");
          onDone();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <TextField
        label={t("mobile.edu.report.goalsLabel", "Goals (optional)")}
        value={goals}
        onChangeText={(v) => setGoals(v.slice(0, PLAN.goalsMax))}
        multiline
        editable={!busy}
        placeholder={t("mobile.edu.report.goalsPlaceholder", "e.g. Read on her own by summer")}
        style={{ minHeight: 72 }}
      />
      <TextField
        label={t("mobile.edu.report.subjectsLabel", "Subjects (optional)")}
        value={subjects}
        onChangeText={(v) => setSubjects(v.slice(0, PLAN.subjectsMax))}
        editable={!busy}
        placeholder={t("mobile.edu.report.subjectsPlaceholder", "e.g. Maths, reading, science")}
      />
      <TextField
        label={t("mobile.edu.report.hoursLabel", "Hours a week (optional)")}
        value={hours}
        onChangeText={(v) => setHours(v.replace(/[^0-9]/g, "").slice(0, 2))}
        keyboardType="number-pad"
        editable={!busy}
        placeholder={t("mobile.edu.report.hoursPlaceholder", "e.g. 10")}
        error={badHours ? t("mobile.edu.report.hoursRange", "From {min} to {max} hours.", { min: t.number(PLAN.hoursMin), max: t.number(PLAN.hoursMax) }) : undefined}
      />
      <TextField
        label={t("mobile.edu.report.notesLabel", "Notes (optional)")}
        value={notes}
        onChangeText={(v) => setNotes(v.slice(0, PLAN.notesMax))}
        multiline
        editable={!busy}
        placeholder={t("mobile.edu.report.notesPlaceholder", "Anything to keep in mind")}
        style={{ minHeight: 72 }}
      />
      <ShareRow
        value={shared}
        onChange={setShared}
        disabled={busy}
        label={t("mobile.edu.report.share", "Let this child's teachers see the plan")}
        hint={t("mobile.edu.report.shareHint", "Teachers of their courses see it next to their progress. Otherwise only you see it.")}
      />
      {error ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.danger }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={t("mobile.edu.materials.save", "Save")} icon="check" size="sm" loading={busy} disabled={badHours} onPress={submit} />
        <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={busy} onPress={onDone} />
      </View>
    </View>
  );
}
