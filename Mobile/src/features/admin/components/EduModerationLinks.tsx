/**
 * Buttons on the Education admin screens: course reviews (all, or one
 * course's) and teacher profile changes, with how many wait.
 */
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { useArea } from "@/theme";
import { Button } from "@/ui";
import { eduModerationAdmin } from "../api/edu-moderation-api";
import { adminKey, useAdminQuery } from "../hooks/use-admin";
import { useAdminCan } from "../store/admin-session";

/** "Reviews" and "Teacher profile changes (n)", for the course queue's header row. */
export function EduModerationLinks() {
  const t = useT();
  const a = useArea("admin");
  const allowed = useAdminCan("education");
  const count = useAdminQuery(adminKey("education-teacher-count"), () => eduModerationAdmin.teacherChangeCount(), allowed);
  if (!allowed) return null;
  const n = count.data?.openCount ?? 0;
  return (
    <>
      <Button
        title={t("mobile.admin.edu.reviewsLink", "Reviews")}
        icon="star"
        size="sm"
        variant="tonal"
        color={a.color}
        textColor={a.text}
        onPress={() => router.push("/admin/education/reviews")}
      />
      <Button
        title={n > 0 ? t("mobile.admin.edu.teacherChangesCount", "Teacher profile changes ({count})", { count: t.number(n) }) : t("mobile.admin.edu.teacherChanges", "Teacher profile changes")}
        icon="edit-note"
        size="sm"
        variant="tonal"
        color={a.color}
        textColor={a.text}
        onPress={() => router.push("/admin/education/teachers")}
      />
    </>
  );
}

/** "Reviews" for one course, on its admin screen. */
export function CourseReviewsLink({ courseId, title }: { courseId: string; title: string }) {
  const t = useT();
  const a = useArea("admin");
  return (
    <Button
      title={t("mobile.admin.edu.courseReviews", "Reviews of this course")}
      icon="star"
      size="sm"
      variant="tonal"
      color={a.color}
      textColor={a.text}
      style={{ alignSelf: "flex-start" }}
      onPress={() => router.push({ pathname: "/admin/education/reviews", params: { courseId, title } })}
    />
  );
}
