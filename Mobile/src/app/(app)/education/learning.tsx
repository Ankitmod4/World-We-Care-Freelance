/**
 * My learning: GET /api/user/education/learning → { courses, upcoming }.
 * Your next classes across every course (tap → the course), then the
 * courses you're enrolled in.
 */
import { Pressable, View } from "react-native";
import { CourseCard, SessionRow, eduRoutes, useLearning } from "@/features/education";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, GroupHeading, LoadingView, Page, useCardLook } from "@/ui";

export default function LearningScreen() {
  const { spacing, scheme, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useLearning();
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
          message={t("mobile.edu.learningEmptyMessage", "Courses are free and taught by verified teachers.")}
          actionLabel={t("mobile.edu.browse", "Browse courses")}
          onAction={() => eduRoutes.courses()}
        />
      </Page>
    );
  }

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.nextClasses", "Next classes")} count={data.upcoming.length || undefined} />
        {data.upcoming.length ? (
          <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
            {data.upcoming.map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => eduRoutes.course(s.course.slug)}
                accessibilityRole="link"
                accessibilityLabel={t("mobile.edu.classA11y", "{title}, {course}. Open the course", { title: s.title, course: s.course.title })}
                style={({ pressed }) => ({
                  opacity: pressed ? 0.7 : 1,
                  borderBottomWidth: i < data.upcoming.length - 1 ? 1 : 0,
                  borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
                })}
              >
                <SessionRow session={s} courseTitle={s.course.title} compact />
              </Pressable>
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
          <CourseCard key={c.id} item={c} onPress={() => eduRoutes.course(c.slug)} />
        ))}
      </View>
    </Page>
  );
}
