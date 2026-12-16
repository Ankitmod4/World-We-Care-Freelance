/**
 * A teacher's page: GET /api/user/education/teachers/[userId] → { teacher, courses }.
 * Avatar, name and headline; where they are, their time zone, subjects,
 * languages and website; their rating and years teaching; qualifications;
 * about; their published courses; and their member profile.
 */
import { View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { ComplaintButton, CourseCard, RatingLine, eduRoutes, teacherCountry, useTeacher, zoneWithOffset } from "@/features/education";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, StatusPill, useCardLook, type IconName } from "@/ui";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/education/teachers" as Href));
/** The teacher's own words in the reader's language ("Translate", content kind "teacher", by user id). */
const TEACHER_FIELDS = ["headline", "bio"] as const;

function Fact({ icon, text }: { icon: IconName; text: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
      <Icon name={icon} size={17} color={colors.textMuted} />
      <AppText style={{ flex: 1, fontSize: 14, lineHeight: 19 }} selectable>
        {text}
      </AppText>
    </View>
  );
}

export default function TeacherScreen() {
  const { userId = "" } = useLocalSearchParams<{ userId: string }>();
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useTeacher(userId);
  const tr = useTranslatedFields("teacher", q.data?.teacher.userId ?? "", TEACHER_FIELDS);

  if (!q.data) {
    const missing = !userId || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="library" title={t("mobile.edu.teacherTitle", "Teacher")} back>
        {missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.edu.teacherMissingTitle", "This teacher isn't here")}
            message={t("mobile.edu.teacherMissingMessage", "They may no longer be teaching on World We Care.")}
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

  const { teacher, courses } = q.data;
  const country = teacherCountry(teacher.country, t.locale);
  const website = teacher.website;

  return (
    <Page area="library" title={t("mobile.edu.teacherTitle", "Teacher")} back refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar uri={teacher.avatarUrl} name={teacher.name} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <AppText accessibilityRole="header" style={{ flexShrink: 1, fontSize: 20, lineHeight: 26, fontWeight: "700" }}>
                {teacher.name}
              </AppText>
              <Icon name="verified" size={17} color={gold} />
            </View>
            {teacher.headline ? (
              <AppText tone="muted" style={{ fontSize: 14.5, lineHeight: 20 }}>
                {tr.pick("headline", teacher.headline)}
              </AppText>
            ) : null}
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <StatusPill label={t("mobile.edu.verifiedTeacher", "Verified teacher")} color={statusColors.gold} />
          {teacher.worksWithChildren ? <StatusPill label={t("mobile.edu.worksWithChildren", "Verified to teach children")} emoji="🧒" color={statusColors.success} /> : null}
        </View>
        <RatingLine rating={teacher.rating} size={14} />
        {teacher.headline || teacher.bio ? <TranslateToggle tr={tr} /> : null}
        <View style={{ gap: spacing.xs + 2 }}>
          {teacher.experienceYears !== null && teacher.experienceYears !== undefined ? (
            <Fact icon="emoji-events" text={t.plural("mobile.edu.experienceYears", teacher.experienceYears, { one: "{count} year teaching", other: "{count} years teaching" })} />
          ) : null}
          {country ? <Fact icon="public" text={country} /> : null}
          {teacher.timezone ? <Fact icon="schedule" text={zoneWithOffset(teacher.timezone)} /> : null}
          {teacher.subjects ? <Fact icon="menu-book" text={teacher.subjects} /> : null}
          {teacher.languages ? <Fact icon="translate" text={teacher.languages} /> : null}
          <Fact
            icon="group"
            text={[
              t.plural("mobile.edu.courseCount", teacher.publishedCourses, { one: "{count} course", other: "{count} courses" }),
              t.plural("mobile.edu.studentCount", teacher.studentCount, { one: "{count} student", other: "{count} students" }),
            ].join(" · ")}
          />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button title={t("mobile.edu.viewProfile", "Profile")} icon="person-outline" variant="secondary" size="sm" onPress={() => router.push({ pathname: "/u/[id]", params: { id: teacher.userId } })} />
          {website ? <Button title={t("mobile.edu.website", "Website")} icon="language" variant="secondary" size="sm" onPress={() => void WebBrowser.openBrowserAsync(website)} /> : null}
        </View>
      </View>

      {teacher.qualifications ? (
        <View style={{ gap: spacing.sm }}>
          <GroupHeading label={t("mobile.edu.qualifications", "Qualifications")} />
          <View style={[card, { padding: spacing.lg - 2, gap: spacing.sm }]}>
            {teacher.qualifications
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean)
              .map((l, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
                  <View style={{ paddingTop: 2 }}>
                    <Icon name="verified-user" size={16} color={gold} />
                  </View>
                  <AppText selectable style={{ flex: 1, fontSize: 14.5, lineHeight: 20 }}>
                    {l}
                  </AppText>
                </View>
              ))}
          </View>
        </View>
      ) : null}

      {teacher.bio ? (
        <View style={{ gap: spacing.sm }}>
          <GroupHeading label={t("mobile.edu.aboutTeacher", "About")} />
          <AppText selectable style={{ fontSize: 15.5, lineHeight: 22 }}>
            {tr.pick("bio", teacher.bio)}
          </AppText>
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.teacherCourses", "Courses")} count={courses.length || undefined} />
        {courses.length ? (
          courses.map((c) => <CourseCard key={c.id} item={c} hideTeacher onPress={() => eduRoutes.course(c.slug)} />)
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.edu.teacherNoCourses", "No published courses right now.")}
          </AppText>
        )}
      </View>
      <ComplaintButton kind="TEACHER" targetId={teacher.userId} name={teacher.name} />
    </Page>
  );
}
