/**
 * My learning: GET /api/user/education/learning → { courses, upcoming }.
 * Your next classes across every course (tap → the course), then the
 * courses you or your children are in (with who is in each), and a link
 * to your children's profiles.
 *
 * Each next class shows how to join it and "Join class" from 15 minutes
 * before the start (ClassroomPanel); with several of the family on the
 * course it asks who is joining.
 */
import { Pressable, View } from "react-native";
import { ClassroomPanel, CourseCard, SessionRow, eduRoutes, hasClassroom, useLearning, type ClassLearner } from "@/features/education";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, GroupHeading, ListRow, LoadingView, Page, useCardLook } from "@/ui";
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
        <FamilyRow />
      </Page>
    );
  }

  // Say who is in each course once a child is in any of them (otherwise it's always "You").
  const family = data.courses.some((c) => c.learners.some((l) => l.name !== null));
  // Who can join each course's classes ("self" has name null).
  const joiners = (courseId: string): ClassLearner[] =>
    (data.courses.find((c) => c.id === courseId)?.learners ?? []).map((l) => ({ key: l.key, name: l.name ?? t("mobile.edu.family.you", "You") }));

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
      </View>

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.yourCourses", "Your courses")} count={data.courses.length} />
        {data.courses.map((c) => (
          <CourseCard key={c.id} item={c} learners={family && c.learners.length ? names(c.learners) : undefined} onPress={() => eduRoutes.course(c.slug)} />
        ))}
      </View>

      <FamilyRow />
    </Page>
  );
}
