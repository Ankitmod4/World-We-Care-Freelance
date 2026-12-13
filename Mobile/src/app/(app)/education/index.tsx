/**
 * Education home (GET /api/user/education).
 * Top to bottom: categories (→ the catalogue filtered by that category),
 * My learning, your children (signed in), Starting soon and New courses rails, the teachers
 * directory, and the Teach card: verified teachers go to their teaching
 * area, everyone else is pointed to Settings → Verification.
 */
import { View } from "react-native";
import { type Href } from "expo-router";
import { MiniCard, Rail } from "@/features/content";
import { classDay, eduRoutes, useEducationHome } from "@/features/education";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, ErrorView, IconTile, ListRow, LoadingView, Page, SectionHeader, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

/** The Teach card: your teaching area, or how to become a teacher. */
function TeachCard({ isTeacher }: { isTeacher: boolean }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={{ ...card, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.md, padding: spacing.md + 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, flexGrow: 1, flexShrink: 1, flexBasis: 200 }}>
        <IconTile icon={isTeacher ? "menu-book" : "verified-user"} size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
            {isTeacher ? t("mobile.edu.teachTitle", "Your teaching") : t("mobile.edu.becomeTeacherTitle", "Want to teach?")}
          </AppText>
          <AppText variant="caption" tone="muted">
            {isTeacher
              ? t("mobile.edu.teachBody", "Create courses, schedule classes and see who's enrolled.")
              : t("mobile.edu.pay.becomeTeacherBody", "Get verified as a teacher to run free or paid courses for the community.")}
          </AppText>
        </View>
      </View>
      {isTeacher ? (
        <Button title={t("mobile.edu.openTeaching", "Open")} size="sm" variant="secondary" onPress={eduRoutes.teach} />
      ) : (
        <Button title={t("mobile.edu.getVerified", "Get verified")} size="sm" variant="secondary" onPress={eduRoutes.verify} />
      )}
    </View>
  );
}

function CourseMini({ c, soon }: { c: Ed.CourseCard; soon?: boolean }) {
  const t = useT();
  const when = c.nextSessionAt ? classDay(t, c.nextSessionAt) : null;
  const meta = [c.teacher.name, soon ? when : t.plural("mobile.edu.classCount", c.sessionCount, { one: "{count} class", other: "{count} classes" })].filter(Boolean).join(" · ");
  const d = soon && c.nextSessionAt ? new Date(c.nextSessionAt) : null;
  return (
    <MiniCard
      title={c.title}
      meta={meta}
      uri={c.coverUrl}
      emoji={c.category?.emoji || "📚"}
      area="library"
      badge={d ? { top: t.date(d, { month: "short" }).toUpperCase(), bottom: String(d.getDate()) } : undefined}
      onPress={() => eduRoutes.course(c.slug)}
    />
  );
}

export default function EducationHome() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useEducationHome();
  const home = q.data;

  const header = {
    area: "library" as const,
    title: t("mobile.edu.title", "Education"),
    subtitle: t("mobile.edu.pay.subtitle", "Courses from verified teachers"),
    action: { label: t("mobile.edu.browse", "Browse courses"), icon: "search" as const, onPress: () => eduRoutes.courses() },
  };

  if (!home) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.edu.categories", "Categories")} emoji="🧭" />
        {home.categories.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityLabel={t("mobile.edu.categoriesA11y", "Course categories")}>
            <Chip label={t("mobile.edu.allCourses", "All courses")} onPress={() => eduRoutes.courses()} />
            {home.categories.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                emoji={c.emoji ?? undefined}
                count={c.courseCount || undefined}
                accessibilityLabel={t.plural("mobile.edu.categoryA11y", c.courseCount, { one: "{name}, {count} course", other: "{name}, {count} courses" }, { name: c.name })}
                onPress={() => eduRoutes.courses({ category: c.slug })}
              />
            ))}
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.edu.noCategories", "No categories yet.")}
          </AppText>
        )}
      </View>

      <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
        <ListRow
          icon="menu-book"
          title={t("mobile.edu.myLearning", "My learning")}
          subtitle={
            home.me.enrolledCount
              ? t.plural("mobile.edu.enrolledCount", home.me.enrolledCount, { one: "You're enrolled in {count} course", other: "You're enrolled in {count} courses" })
              : t("mobile.edu.myLearningEmpty", "Courses you enrol in and your next classes")
          }
          onPress={eduRoutes.learning}
          divider
        />
        {home.me.signedIn ? (
          <ListRow
            icon="groups"
            title={t("mobile.edu.family.title", "Your children")}
            subtitle={t("mobile.edu.family.rowSubtitle", "Add your children to enrol them in courses for young people")}
            onPress={eduRoutes.family}
            divider
          />
        ) : null}
        <ListRow
          icon="people-outline"
          title={t("mobile.edu.teachers", "Teachers")}
          subtitle={t.plural("mobile.edu.teacherCount", home.teacherCount, { one: "{count} verified teacher", other: "{count} verified teachers" })}
          onPress={eduRoutes.teachers}
        />
      </View>

      <Rail
        title={t("mobile.edu.startingSoon", "Starting soon")}
        area="library"
        href={{ pathname: "/education/courses", params: { sort: "soon" } } as Href}
        empty={t("mobile.edu.startingSoonEmpty", "No classes coming up yet.")}
      >
        {home.startingSoon.map((c) => (
          <CourseMini key={c.id} c={c} soon />
        ))}
      </Rail>

      <Rail title={t("mobile.edu.newCourses", "New courses")} area="library" href={"/education/courses" as Href} empty={t("mobile.edu.newCoursesEmpty", "No courses yet. Check back soon.")}>
        {home.newest.map((c) => (
          <CourseMini key={c.id} c={c} />
        ))}
      </Rail>

      {home.me.signedIn ? <TeachCard isTeacher={home.me.isTeacher} /> : null}

      {home.me.isTeacher && !home.me.worksWithChildren ? (
        <AppText variant="caption" tone="muted" style={{ marginTop: -spacing.sm }}>
          {t("mobile.edu.childrenNote", "Courses for teenagers, children or all ages need you to be verified to work with children.")}
        </AppText>
      ) : null}
    </Page>
  );
}
