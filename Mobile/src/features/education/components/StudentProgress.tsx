/**
 * Progress by student (the course's teacher):
 * GET /api/user/education/courses/[id]/student-progress.
 * Per learner with a place: attendance (only classes they could attend),
 * work handed in and marked with the average mark, lessons done, when
 * they last joined a class, and their learning plan when they (or a
 * child's parent) let their teachers see it. Loaded when opened.
 */
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, ProgressBar, SkeletonRow, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useStudentProgress } from "../learner-api";

export function StudentProgressCard({ courseId }: { courseId: string }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [open, setOpen] = useState(false);
  const q = useStudentProgress(courseId, open);

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <View style={{ gap: 2 }}>
        <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
          {t("mobile.edu.sp.title", "Progress by student")}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
          {t("mobile.edu.sp.intro", "Attendance, work, lessons and shared learning plans, learner by learner.")}
        </AppText>
      </View>
      <View style={{ flexDirection: "row" }}>
        <Button
          title={open ? t("mobile.edu.perf.hide", "Hide") : t("mobile.edu.sp.show", "See each student")}
          icon={open ? "expand-less" : "groups"}
          variant="secondary"
          size="sm"
          onPress={() => setOpen((x) => !x)}
        />
      </View>
      {!open ? null : q.data ? (
        q.data.students.length ? (
          <View>
            {q.data.students.map((s, i) => (
              <StudentRow key={s.enrollmentId} s={s} first={i === 0} />
            ))}
          </View>
        ) : (
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {t("mobile.edu.sp.none", "No students yet.")}
          </AppText>
        )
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

function Fact({ value, label }: { value: string; label: string }) {
  const { colors, spacing, radius, scheme } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ flexGrow: 1, flexBasis: 120, gap: 1, padding: spacing.sm + 2, borderRadius: radius.md, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.05)" : colors.surfaceAlt }}
    >
      <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
      <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16 }}>
        {label}
      </AppText>
    </View>
  );
}

function StudentRow({ s, first }: { s: Ed.StudentProgressRow; first: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const [planOpen, setPlanOpen] = useState(false);
  const a = s.attendance;
  const w = s.work;
  const pct = (n: number) => t("mobile.edu.perf.pct", "{n}%", { n: t.number(n) });
  const who = s.parent
    ? [
        s.childAge !== null ? t("mobile.edu.sp.childAge", "Child, age {age}", { age: t.number(s.childAge) }) : t("mobile.edu.sp.child", "Child"),
        t("mobile.edu.sp.parent", "parent: {name}", { name: s.parent.name }),
      ].join(" · ")
    : t("mobile.edu.sp.enrolled", "Enrolled {when}", { when: timeAgo(s.enrolledAt) });

  return (
    <View style={{ gap: spacing.sm, paddingVertical: spacing.md, borderTopWidth: first ? 0 : 1, borderTopColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar name={s.name} uri={s.parent ? null : s.avatarUrl} size={36} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700" }} numberOfLines={2}>
            {s.name}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {who}
          </AppText>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Fact
          value={a.rate === null ? "–" : pct(a.rate)}
          label={t("mobile.edu.sp.attendance", "Attendance, {n} of {held}", { n: t.number(a.attended), held: t.number(a.held) })}
        />
        <Fact
          value={w.set ? t("mobile.edu.perf.ofN", "{n} of {total}", { n: t.number(w.submitted), total: t.number(w.set) }) : "–"}
          label={t("mobile.edu.sp.work", "Work handed in, {g} marked", { g: t.number(w.graded) })}
        />
        <Fact value={w.averageGrade === null ? "–" : pct(w.averageGrade)} label={t("mobile.edu.sp.average", "Average mark")} />
        {s.lessons.total ? (
          <Fact
            value={t("mobile.edu.perf.ofN", "{n} of {total}", { n: t.number(s.lessons.done), total: t.number(s.lessons.total) })}
            label={t("mobile.edu.sp.lessons", "Lessons done")}
          />
        ) : null}
      </View>
      {a.rate !== null ? <ProgressBar value={a.rate / 100} accessibilityLabel={t("mobile.edu.sp.attendanceA11y", "Attendance {n}%", { n: t.number(a.rate) })} /> : null}
      <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
        {a.lastAttendedAt
          ? t("mobile.edu.sp.last", "Last joined a class {when}", { when: timeAgo(a.lastAttendedAt) })
          : t("mobile.edu.sp.never", "Hasn't joined a class yet")}
      </AppText>
      {s.plan ? (
        <>
          <View style={{ flexDirection: "row" }}>
            <Button
              title={planOpen ? t("mobile.edu.sp.hidePlan", "Hide learning plan") : t("mobile.edu.sp.showPlan", "Learning plan")}
              icon={planOpen ? "expand-less" : "edit-note"}
              variant="ghost"
              size="xs"
              onPress={() => setPlanOpen((x) => !x)}
            />
          </View>
          {planOpen ? <PlanView plan={s.plan} byParent={!!s.parent} /> : null}
        </>
      ) : null}
    </View>
  );
}

function PlanView({ plan, byParent }: { plan: Ed.SharedPlan; byParent: boolean }) {
  const { colors, spacing, radius, scheme } = useTheme();
  const t = useT();
  const line = (label: string, value: string | null) =>
    value ? (
      <View style={{ gap: 1 }}>
        <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700" }}>
          {label}
        </AppText>
        <AppText selectable style={{ fontSize: 14, lineHeight: 20 }}>
          {value}
        </AppText>
      </View>
    ) : null;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.05)" : colors.surfaceAlt }}>
      <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
        {byParent ? t("mobile.edu.sp.planByParent", "Shared by their parent") : t("mobile.edu.sp.planShared", "Shared with you")}
      </AppText>
      {line(t("mobile.edu.report.goals", "Goals"), plan.goals)}
      {line(t("mobile.edu.report.subjects", "Subjects"), plan.subjects)}
      {line(t("mobile.edu.sp.hours", "Hours a week"), plan.hoursPerWeek ? t.number(plan.hoursPerWeek) : null)}
      {line(t("mobile.edu.report.notes", "Notes"), plan.notes)}
    </View>
  );
}
