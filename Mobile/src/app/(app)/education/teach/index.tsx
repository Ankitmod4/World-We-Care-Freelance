/**
 * Your teaching: GET /api/user/education/teaching → { courses, isTeacher, worksWithChildren }.
 * Your teacher profile, "New course", and every course you've made (any
 * status) → Manage. Members who aren't verified teachers are pointed to
 * Settings → Verification.
 */
import { View } from "react-native";
import { router } from "expo-router";
import { useMe } from "@/features/profile";
import { CavalryNotice } from "@/features/cavalry";
import { COURSE_STATUS, CourseCard, TeachBookingRows, eduRoutes, useTeaching } from "@/features/education";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, GroupHeading, ListRow, LoadingView, Page, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

/** Courses that need you first: sent back, then drafts; then the rest. */
const ORDER: Record<Ed.CourseStatus, number> = { REJECTED: 0, DRAFT: 1, PENDING: 2, PUBLISHED: 3, ARCHIVED: 4, REMOVED: 5 };

export default function TeachScreen() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const me = useMe();
  const q = useTeaching();
  const data = q.data;

  const header = {
    area: "library" as const,
    title: t("mobile.edu.teachTitle", "Your teaching"),
    subtitle: t("mobile.edu.teachSubtitle", "Courses you run"),
  };

  if (!data) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }

  if (!data.isTeacher) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        <EmptyState
          emoji="🎓"
          title={t("mobile.edu.notTeacherTitle", "Only verified teachers can run courses")}
          message={t("mobile.edu.notTeacherMessage", "Apply as a teacher under Settings → Verification. Once the team approves you, you can create courses here.")}
          actionLabel={t("mobile.edu.getVerified", "Get verified")}
          onAction={eduRoutes.verify}
        />
      </Page>
    );
  }

  const courses = [...data.courses].sort((a, b) => ORDER[a.status] - ORDER[b.status]);

  return (
    <Page
      {...header}
      action={{ label: t("mobile.edu.newCourse", "New course"), icon: "add", onPress: eduRoutes.newCourse }}
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
        <ListRow
          icon="person-outline"
          title={t("mobile.edu.teacherProfile", "Teacher profile")}
          subtitle={t("mobile.edu.teacherProfileHint", "Headline, subjects, languages and time zone")}
          onPress={eduRoutes.profile}
          divider
        />
        {me ? (
          <>
            <ListRow
              icon="school"
              title={t("mobile.edu.viewTeacherPage", "View my teacher page")}
              subtitle={t("mobile.edu.viewTeacherPageHint", "What families see: your profile, courses and reviews")}
              onPress={() => eduRoutes.teacher(me.id)}
              divider
            />
            <ListRow
              icon="person-outline"
              title={t("mobile.edu.viewMyProfile", "View my profile")}
              subtitle={t("mobile.edu.viewMyProfileHint", "Your member profile, with your posts and a Teacher section")}
              onPress={() => router.push({ pathname: "/u/[id]", params: { id: me.id } })}
            />
          </>
        ) : null}
      </View>

      <TeachBookingRows />

      {data.worksWithChildren ? null : (
        <CavalryNotice tone="neutral" icon="info-outline" title={t("mobile.edu.adultsOnlyTitle", "Courses for adults")}>
          {t("mobile.edu.adultsOnly", "Courses for teenagers, children or all ages need you to be verified to work with children. You can add that to your teacher verification under Settings → Verification.")}
        </CavalryNotice>
      )}

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.myCourses", "My courses")} count={courses.length || undefined} />
        {courses.length ? (
          courses.map((c) => <CourseCard key={c.id} item={c} showStatus hideTeacher onPress={() => eduRoutes.manage(c.id)} />)
        ) : (
          <EmptyState
            emoji="📚"
            title={t("mobile.edu.noCoursesYet", "You haven't made a course yet")}
            message={t("mobile.edu.noCoursesYetMessage", "Start with a draft. Add classes, then send it to the Education team for review.")}
            actionLabel={t("mobile.edu.newCourse", "New course")}
            onAction={eduRoutes.newCourse}
          />
        )}
        {courses.some((c) => c.status === "REJECTED") ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.edu.rejectedHint", "Courses marked “{status}” have a note from the team. Open one to read it.", { status: t.msg(COURSE_STATUS.REJECTED.label) })}
          </AppText>
        ) : null}
      </View>
    </Page>
  );
}
