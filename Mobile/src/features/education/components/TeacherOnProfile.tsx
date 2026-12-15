/**
 * The Teacher section of a member's ordinary profile.
 *
 * A teacher is a member like anyone else: same profile, posts, rooms
 * and Inspired/Inspirers. Teaching is an add-on, so the profile shows it
 * as one section: headline, subjects, courses, students and rating, and
 * a way to their teacher page (and, on your own profile, to your
 * teaching). Nothing shows for someone who isn't a verified teacher:
 * the teacher endpoint answers 404 and this stays out of the way.
 */
import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, GroupHeading, Icon, useCardLook } from "@/ui";
import { educationApi, educationKeys } from "../api";

export function TeacherOnProfile({ userId, self = false }: { userId: string; self?: boolean }) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const card = useCardLook();
  const q = useQuery({
    queryKey: educationKeys.teacher(userId),
    queryFn: ({ signal }) => educationApi.teacher(userId, signal),
    enabled: !!userId,
    // Most members aren't teachers: a 404 is the normal answer, not something to retry.
    retry: false,
    staleTime: 5 * 60_000,
  });
  const teacher = q.data?.teacher;
  if (!teacher) return null;

  const facts = [
    t.plural("mobile.edu.onProfile.courses", teacher.publishedCourses, { one: "{count} course", other: "{count} courses" }),
    t.plural("mobile.edu.onProfile.students", teacher.studentCount, { one: "{count} student", other: "{count} students" }),
    teacher.rating.average != null
      ? t("mobile.edu.onProfile.rating", "{rating} from {count}", {
          rating: t.number(teacher.rating.average, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
          count: t.plural("mobile.edu.onProfile.reviews", teacher.rating.count, { one: "{count} review", other: "{count} reviews" }),
        })
      : null,
  ].filter(Boolean);

  return (
    <View style={{ gap: spacing.sm }}>
      <GroupHeading label={t("mobile.edu.onProfile.heading", "Teacher")} />
      <View style={[card, { padding: spacing.md + 2, gap: spacing.sm }]}>
        <View style={{ flexDirection: "row", gap: spacing.sm + 2, alignItems: "flex-start" }}>
          <Icon name="school" size={22} color={gold} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "600" }}>{teacher.headline}</AppText>
            {teacher.subjects ? (
              <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
                {teacher.subjects}
              </AppText>
            ) : null}
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {facts.join(" · ")}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button
            title={self ? t("mobile.edu.onProfile.myPage", "My teacher page") : t("mobile.edu.onProfile.page", "Teacher page and courses")}
            icon="school"
            variant="secondary"
            size="sm"
            onPress={() => router.push({ pathname: "/education/teachers/[userId]", params: { userId } } as Href)}
          />
          {self ? (
            <Button title={t("mobile.edu.onProfile.teaching", "My teaching")} icon="edit" variant="secondary" size="sm" onPress={() => router.push("/education/teach" as Href)} />
          ) : null}
        </View>
      </View>
    </View>
  );
}
