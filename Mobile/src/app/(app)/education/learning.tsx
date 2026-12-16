/**
 * My learning: GET /api/user/education/learning → { courses, upcoming, recentMaterials }.
 * Your next classes across every course (tap → the course), the newest
 * learning material (tap → that course's material), then the courses you
 * or your children are in (with who is in each and how much material they
 * have), and a link to your children's profiles.
 *
 * Each next class shows how to join it and "Join class" from 15 minutes
 * before the start (ClassroomPanel); with several of the family on the
 * course it asks who is joining.
 *
 * Each course card shows every learner's progress (how far through, classes
 * attended, assignments done, average mark). "History" (loaded when opened)
 * lists every place ever held, with its state and progress, and every course
 * payment, with refunds.
 */
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import {
  COMPLETION,
  ClassroomPanel,
  CourseCard,
  DownloadMyClassesButton,
  MyPlanCard,
  ENROLLMENT_STATUS,
  ProgressBlock,
  SessionRow,
  coursePrice,
  dayLabel,
  eduRoutes,
  hasClassroom,
  materialLook,
  materialType,
  useLearning,
  useLearningHistory,
  type ClassLearner,
} from "@/features/education";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, Icon, IconTile, ListRow, LoadingView, Page, SkeletonRow, StatusPill, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

/** Link to your children's profiles. */
function FamilyRow() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
      <ListRow
        icon="groups"
        title={t("mobile.edu.family.title", "Your children")}
        subtitle={t("mobile.edu.family.rowSubtitle", "Add your children to enrol them in courses for young people")}
        onPress={eduRoutes.family}
      />
    </View>
  );
}

/** The newest learning material across your courses; tap → that course's material. */
function NewMaterial({ items }: { items: Ed.LearningResponse["recentMaterials"] }) {
  const { spacing, scheme, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  if (!items.length) return null;
  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.materials.newHeading", "New material")} count={items.length} />
      <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
        {items.map((m, i) => {
          const look = materialLook(materialType(m));
          const meta = [m.course.title, timeAgo(m.createdAt)].join(" · ");
          return (
            <Pressable
              key={m.id}
              onPress={() => eduRoutes.materials(m.course.slug)}
              accessibilityRole="link"
              accessibilityLabel={t("mobile.edu.materials.newA11y", "{title}, {type}, in {course}. Open the course's material", {
                title: m.title,
                type: t.msg(look.label),
                course: m.course.title,
              })}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                paddingVertical: spacing.md - 2,
                borderBottomWidth: i < items.length - 1 ? 1 : 0,
                borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <IconTile icon={look.icon} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }} numberOfLines={2}>
                  {m.title}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }} numberOfLines={1}>
                  {meta}
                </AppText>
              </View>
              <Icon name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Each learner's progress on a course card. */
function CourseProgress({ learners, named }: { learners: Ed.LearningResponse["courses"][number]["learners"]; named: boolean }) {
  const { spacing, scheme, colors } = useTheme();
  const t = useT();
  const shown = learners.filter((l) => l.progress);
  if (!shown.length) return null;
  return (
    <View style={{ gap: spacing.md, marginTop: spacing.xs, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border }}>
      {shown.map((l) => (
        <ProgressBlock key={l.key} progress={l.progress!} name={named ? (l.name ?? t("mobile.edu.family.you", "You")) : null} />
      ))}
    </View>
  );
}

/** Every place ever held and every course payment; loaded when opened. */
function History() {
  const { spacing, scheme, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [open, setOpen] = useState(false);
  const q = useLearningHistory(open);
  const line = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;
  const data = q.data;

  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.history.title", "History")} />
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
            {t("mobile.edu.history.intro", "Every course you or your children have been on, and what you've paid.")}
          </AppText>
        </View>
        <View style={{ flexDirection: "row" }}>
          <Button
            title={open ? t("mobile.edu.history.hide", "Hide history") : t("mobile.edu.history.show", "Show history")}
            icon={open ? "expand-less" : "expand-more"}
            variant="secondary"
            size="sm"
            onPress={() => setOpen((x) => !x)}
          />
        </View>
        {!open ? null : !data ? (
          q.isError ? (
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
          ) : (
            <View style={{ gap: spacing.sm }}>
              <SkeletonRow />
              <SkeletonRow />
            </View>
          )
        ) : (
          <>
            <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700" }} accessibilityRole="header">
              {t("mobile.edu.history.places", "Courses")}
            </AppText>
            {data.enrollments.length ? (
              <View>
                {data.enrollments.map((e, i) => {
                  const st = ENROLLMENT_STATUS[e.status];
                  const done = e.progress?.status === "COMPLETED";
                  const when = e.endedAt
                    ? t("mobile.edu.history.fromTo", "{from} to {to}", { from: dayLabel(t, e.enrolledAt), to: dayLabel(t, e.endedAt) })
                    : t("mobile.edu.history.since", "Since {from}", { from: dayLabel(t, e.enrolledAt) });
                  return (
                    <Pressable
                      key={e.id}
                      onPress={() => eduRoutes.course(e.course.slug)}
                      accessibilityRole="link"
                      style={({ pressed }) => ({ gap: 4, paddingVertical: spacing.sm + 2, borderTopWidth: i ? 1 : 0, borderTopColor: line, opacity: pressed ? 0.7 : 1 })}
                    >
                      <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                        {e.course.title}
                      </AppText>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs + 2 }}>
                        <StatusPill label={done ? t.msg(COMPLETION.COMPLETED.label) : t.msg(st.label)} color={done ? COMPLETION.COMPLETED.color : st.color} />
                        {e.paid ? <StatusPill label={t("mobile.edu.history.paidPlace", "Paid place")} color={statusColors.gold} /> : null}
                      </View>
                      <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                        {[e.learner.name ?? t("mobile.edu.family.you", "You"), when, e.progress ? t("mobile.edu.progress.percent", "{percent}% through", { percent: t.number(e.progress.percent) }) : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </AppText>
                      {e.removedReason ? (
                        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                          {t("mobile.edu.history.reason", "Reason: {reason}", { reason: e.removedReason })}
                        </AppText>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
                {t("mobile.edu.history.noPlaces", "No courses yet.")}
              </AppText>
            )}

            <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", marginTop: spacing.xs }} accessibilityRole="header">
              {t("mobile.edu.history.payments", "Payments")}
            </AppText>
            {data.payments.length ? (
              <View>
                {data.payments.map((p, i) => {
                  // REFUNDED is also a partial refund: only the amount decides "all of it".
                  const full = p.refundedCents > 0 && p.refundedCents >= p.amountCents;
                  const pill =
                    p.status === "DISPUTED"
                      ? { label: t("mobile.edu.history.disputed", "Disputed"), color: statusColors.warning }
                      : full
                        ? { label: t("mobile.edu.history.refunded", "Refunded"), color: statusColors.neutral }
                        : p.refundedCents > 0
                          ? { label: t("mobile.edu.history.partRefund", "{amount} refunded", { amount: coursePrice(t, p.refundedCents, p.currency) }), color: statusColors.neutral }
                          : { label: t("mobile.edu.history.paid", "Paid"), color: statusColors.success };
                  return (
                    <View key={p.id} style={{ flexDirection: "row", gap: spacing.md, paddingVertical: spacing.sm + 2, borderTopWidth: i ? 1 : 0, borderTopColor: line }}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                          {p.course?.title ?? t("mobile.edu.history.aCourse", "A course")}
                        </AppText>
                        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                          {[p.purpose === "DONATION" ? t("mobile.edu.history.donation", "Donation") : t("mobile.edu.history.fee", "Course place"), dayLabel(t, p.at)].join(" · ")}
                        </AppText>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
                          <StatusPill label={pill.label} color={pill.color} />
                          {!full && p.status !== "DISPUTED" ? (
                            <Button
                              title={t("mobile.edu.history.askRefund", "Ask for a refund")}
                              variant="ghost"
                              size="sm"
                              onPress={() => router.push({ pathname: "/support/new", params: { kind: "DISPUTE", targetType: "DONATION", targetId: p.id } } as Href)}
                              style={{ paddingHorizontal: 0 }}
                            />
                          ) : null}
                        </View>
                      </View>
                      <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700", fontVariant: ["tabular-nums"], textDecorationLine: full ? "line-through" : "none" }}>
                        {coursePrice(t, p.amountCents, p.currency)}
                      </AppText>
                    </View>
                  );
                })}
              </View>
            ) : (
              <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
                {t("mobile.edu.history.noPayments", "No payments.")}
              </AppText>
            )}
          </>
        )}
      </View>
    </View>
  );
}

/** "You, Mia" */
function useLearnerNames() {
  const t = useT();
  return (learners: Ed.LearningResponse["courses"][number]["learners"]) =>
    learners.map((l) => l.name ?? t("mobile.edu.family.you", "You")).join(", ");
}

export default function LearningScreen() {
  const { spacing, scheme, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useLearning();
  const names = useLearnerNames();
  const data = q.data;

  const header = {
    area: "library" as const,
    title: t("mobile.edu.myLearning", "My learning"),
    subtitle: t("mobile.edu.learningSubtitle", "Your courses and next classes"),
  };

  if (!data) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }

  if (!data.courses.length) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        <EmptyState
          emoji="📚"
          title={t("mobile.edu.learningEmptyTitle", "You haven't enrolled in a course yet")}
          message={t("mobile.edu.pay.learningEmptyMessage", "Courses are taught by verified teachers. Most are free; places on paid ones are bought on the website.")}
          actionLabel={t("mobile.edu.browse", "Browse courses")}
          onAction={() => eduRoutes.courses()}
        />
        <MyPlanCard />
        <FamilyRow />
      </Page>
    );
  }

  // Say who is in each course once a child is in any of them (otherwise it's always "You").
  const family = data.courses.some((c) => c.learners.some((l) => l.name !== null));
  // Who can join each course's classes ("self" has name null).
  const joiners = (courseId: string): ClassLearner[] =>
    (data.courses.find((c) => c.id === courseId)?.learners ?? []).map((l) => ({ key: l.key, name: l.name ?? t("mobile.edu.family.you", "You"), isChild: l.name !== null }));

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.nextClasses", "Next classes")} count={data.upcoming.length || undefined} />
        {data.upcoming.length ? (
          <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
            {data.upcoming.map((s, i) => (
              <View
                key={s.id}
                style={{
                  borderBottomWidth: i < data.upcoming.length - 1 ? 1 : 0,
                  borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
                }}
              >
                <Pressable
                  onPress={() => eduRoutes.course(s.course.slug)}
                  accessibilityRole="link"
                  accessibilityLabel={t("mobile.edu.classA11y", "{title}, {course}. Open the course", { title: s.title, course: s.course.title })}
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                >
                  <SessionRow session={s} courseTitle={s.course.title} compact />
                </Pressable>
                {/* Outside the link so its buttons stay reachable; lined up with the class text (date tile 46 + gap). */}
                {hasClassroom(s) ? (
                  <View style={{ paddingLeft: 46 + spacing.md, paddingBottom: spacing.md - 2, marginTop: -(spacing.xs) }}>
                    <ClassroomPanel courseId={s.course.id} session={s} learners={joiners(s.course.id)} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.edu.noNextClasses", "None of your courses has a class coming up.")}
          </AppText>
        )}
        {data.upcoming.length ? <DownloadMyClassesButton /> : null}
      </View>

      <NewMaterial items={data.recentMaterials ?? []} />

      <MyPlanCard />

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.yourCourses", "Your courses")} count={data.courses.length} />
        {data.courses.map((c) => (
          <CourseCard
            key={c.id}
            item={c}
            learners={family && c.learners.length ? names(c.learners) : undefined}
            materialCount={c.materialCount}
            onPress={() => eduRoutes.course(c.slug)}
            footer={<CourseProgress learners={c.learners} named={family} />}
          />
        ))}
      </View>

      <History />

      <FamilyRow />
    </Page>
  );
}
