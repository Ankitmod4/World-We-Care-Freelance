/**
 * One course: GET /api/user/education/courses/[slugOrId] → { item }.
 *
 * Top to bottom: the cover, the course (category, level, audience, title,
 * summary, teacher → their page, language, size), what you can do ("Who is
 * this for?": you and each of your children with enrol, leave or the reason
 * they can't; a child needs your consent first. Manage for the teacher), the time-zone
 * note, the description, and the classes (upcoming, then earlier ones).
 * Which buttons show comes from `item.me`; the server decides, not the app.
 */
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { CavalryNotice } from "@/features/cavalry";
import { Cover } from "@/features/content";
import {
  AUDIENCE,
  COURSE_STATUS,
  LEVEL,
  SessionRow,
  deviceTimeZone,
  differentZone,
  eduRoutes,
  zoneCity,
  useCourse,
  useEnroll,
  useLeaveCourse,
} from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, Emoji, ErrorView, GroupHeading, Icon, IconButton, LoadingView, Page, StatusPill, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/education" as Href));

export default function CourseScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { spacing } = useTheme();
  const t = useT();
  const q = useCourse(slug);

  if (!q.data) {
    const missing = !slug || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="library" title={t("mobile.edu.courseTitle", "Course")} back>
        {missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.edu.missingTitle", "This course isn't here")}
            message={t("mobile.edu.missingMessage", "It may have been archived or taken down.")}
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

  const item = q.data;
  return (
    <Page
      area="library"
      title={t("mobile.edu.courseTitle", "Course")}
      back
      right={item.me.isTeacher ? <IconButton icon="edit" label={t("mobile.edu.manage", "Manage course")} tone="glass" onPress={() => eduRoutes.manage(item.id)} /> : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      <TeacherBanner item={item} />
      <CourseHeader item={item} />
      <EnrolBox item={item} />
      <ZoneNote item={item} />
      <View style={{ gap: spacing.sm }}>
        <GroupHeading label={t("mobile.edu.about", "About this course")} />
        <AppText selectable style={{ fontSize: 15.5, lineHeight: 22 }}>
          {item.description}
        </AppText>
      </View>
      <Classes item={item} />
    </Page>
  );
}

/** The teacher sees where an unpublished course stands. */
function TeacherBanner({ item }: { item: Ed.CourseDetail }) {
  const t = useT();
  if (!item.me.isTeacher || item.status === "PUBLISHED") return null;
  const status = t.msg(COURSE_STATUS[item.status].label);
  return (
    <CavalryNotice tone={item.status === "REJECTED" || item.status === "REMOVED" ? "danger" : "neutral"} icon="info-outline" title={t("mobile.edu.yourCourseStatus", "Your course: {status}", { status })}>
      {item.reviewNote
        ? item.reviewNote
        : item.status === "PENDING"
          ? t("mobile.edu.pendingNote", "The Education team is looking at it. Only you can see it until it's published.")
          : item.status === "ARCHIVED"
            ? t("mobile.edu.archivedNote", "It's off the catalogue. Enrolled students can still see it.")
            : t("mobile.edu.draftNote", "Only you can see it. Send it for review from Manage course when it's ready.")}
    </CavalryNotice>
  );
}

/** Cover, pills, title, summary, teacher, language and size. */
function CourseHeader({ item }: { item: Ed.CourseDetail }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const a = useArea("library");
  const t = useT();
  const audience = AUDIENCE[item.audience];
  const students = item.maxStudents
    ? t("mobile.edu.studentsOf", "{count}/{max} students", { count: t.number(item.enrollmentCount), max: t.number(item.maxStudents) })
    : t.plural("mobile.edu.studentCount", item.enrollmentCount, { one: "{count} student", other: "{count} students" });
  const classes = t.plural("mobile.edu.classCount", item.sessionCount, { one: "{count} class", other: "{count} classes" });

  return (
    <View style={[card, { overflow: "hidden" }]}>
      <Cover uri={item.coverUrl} emoji={item.category?.emoji || "📚"} palette={a} aspectRatio={16 / 9} rounded={0} fallback={item.id} alt={item.title} />
      <View style={{ padding: spacing.lg - 2, gap: spacing.md - 2 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm + 2, rowGap: spacing.xs }}>
          {item.category ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              {item.category.emoji ? (
                <Emoji size={18} color={gold}>
                  {item.category.emoji}
                </Emoji>
              ) : null}
              <AppText style={{ color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>{item.category.name}</AppText>
            </View>
          ) : null}
          <StatusPill label={t.msg(LEVEL[item.level])} color={statusColors.neutral} />
          <StatusPill label={t.msg(audience.label)} emoji={audience.emoji} color={statusColors.gold} />
          {item.isFull ? <StatusPill label={t("mobile.edu.fullPill", "Full")} color={statusColors.warning} /> : null}
        </View>

        <AppText accessibilityRole="header" style={{ fontSize: 21, lineHeight: 27, fontWeight: "700" }} selectable>
          {item.title}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 15, lineHeight: 21 }} selectable>
          {item.summary}
        </AppText>

        <Pressable
          onPress={() => eduRoutes.teacher(item.teacher.id)}
          accessibilityRole="link"
          accessibilityLabel={t("mobile.edu.openTeacher", "Taught by {name}. Open their teacher page", { name: item.teacher.name })}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, opacity: pressed ? 0.7 : 1 })}
        >
          <Avatar uri={item.teacher.avatarUrl} name={item.teacher.name} size={36} />
          <View style={{ flex: 1, gap: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <AppText style={{ flexShrink: 1, fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={1}>
                {item.teacher.name}
                {item.me.isTeacher ? " (" + t("mobile.edu.you", "you") + ")" : ""}
              </AppText>
              <Icon name="verified" size={15} color={gold} />
            </View>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
              {t("mobile.edu.verifiedTeacher", "Verified teacher")}
            </AppText>
          </View>
          <Icon name="chevron-right" size={20} color={colors.textMuted} />
        </Pressable>

        <View style={{ gap: spacing.xs + 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name="translate" size={17} color={colors.textMuted} />
            <AppText style={{ flex: 1, fontSize: 14, lineHeight: 19 }}>{t("mobile.edu.taughtIn", "Taught in {language}", { language: item.language })}</AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name="group" size={17} color={colors.textMuted} />
            <AppText style={{ flex: 1, fontSize: 14, lineHeight: 19 }}>{[classes, students].join(" · ")}</AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Who is this for? You and each of your children (enrol, leave, or why not), or Manage for the teacher. */
function EnrolBox({ item }: { item: Ed.CourseDetail }) {
  const { colors, spacing, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const enroll = useEnroll(item.id);
  const leave = useLeaveCourse(item.id);

  if (item.me.isTeacher) {
    return (
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {t("mobile.edu.teacherHint", "This is your course. Add classes, send it for review and see your students from Manage course.")}
        </AppText>
        <Button title={t("mobile.edu.manage", "Manage course")} icon="edit" size="sm" variant="secondary" onPress={() => eduRoutes.manage(item.id)} style={{ alignSelf: "flex-start" }} />
      </View>
    );
  }

  const learners = item.me.learners;
  if (!learners.length) {
    return item.me.enrollBlockedReason ? (
      <CavalryNotice tone="neutral" icon="info-outline" title={t("mobile.edu.cantEnrol", "Enrolment")}>
        {item.me.enrollBlockedReason}
      </CavalryNotice>
    ) : null;
  }

  const hasChildren = learners.some((l) => l.isChild);
  const anyEnrolled = learners.some((l) => l.enrolled);
  const busyKey = enroll.isPending ? enroll.variables?.learner : leave.isPending ? leave.variables : undefined;

  const join = async (l: Ed.Learner) => {
    if (l.isChild) {
      const ok = await confirmAction({
        title: t("mobile.edu.family.consentTitle", "Enrol {name}?", { name: l.name }),
        message: t("mobile.edu.family.consent", "I am this child's parent or guardian and agree to them joining this course."),
        confirmText: t("mobile.edu.family.consentConfirm", "I agree, enrol"),
      });
      if (!ok) return;
    }
    enroll.mutate(
      { learner: l.key, parentConsent: l.isChild ? true : undefined },
      {
        onSuccess: () =>
          toast(
            l.isChild
              ? t("mobile.edu.family.childEnrolled", "{name} is enrolled. We'll remind you about the classes.", { name: l.name })
              : t("mobile.edu.enrolled", "You're in. We'll remind you about the classes."),
            "success",
          ),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  const quit = async (l: Ed.Learner) => {
    const ok = await confirmAction(
      l.isChild
        ? {
            title: t("mobile.edu.family.leaveTitle", "Take {name} off this course?", { name: l.name }),
            message: t("mobile.edu.family.leaveMessage", "You'll stop hearing about its classes for them. You can enrol them again later if there's room."),
            confirmText: t("mobile.edu.family.leave", "Take off course"),
            destructive: true,
          }
        : {
            title: t("mobile.edu.leaveTitle", "Leave this course?"),
            message: t("mobile.edu.leaveMessage", "You'll stop hearing about its classes. You can enrol again later if there's room."),
            confirmText: t("mobile.edu.leave", "Leave course"),
            destructive: true,
          },
    );
    if (!ok) return;
    leave.mutate(l.key, {
      onSuccess: () => toast(l.isChild ? t("mobile.edu.family.childLeft", "{name} has left the course.", { name: l.name }) : t("mobile.edu.left", "You've left the course."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.sm }]}>
      <View style={{ gap: 2 }}>
        <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
          {t("mobile.edu.family.whoFor", "Who is this for?")}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
          {anyEnrolled
            ? t("mobile.edu.enrolledHint", "We'll tell you when a class is added, moved or cancelled.")
            : item.maxStudents
              ? t.plural("mobile.edu.placesLeft", Math.max(0, item.maxStudents - item.enrollmentCount), { one: "{count} place left", other: "{count} places left" })
              : t("mobile.edu.family.whoForHint", "Courses are free. Enrol yourself or one of your children.")}
        </AppText>
      </View>

      <View>
        {learners.map((l, i) => {
          const busy = busyKey === l.key;
          const name = l.isChild ? l.name : t("mobile.edu.family.youName", "{name} (you)", { name: l.name });
          const status = l.enrolled
            ? t("mobile.edu.family.enrolledStatus", "Enrolled")
            : l.blockedReason
              ? l.blockedReason
              : l.isChild
                ? t("mobile.edu.family.yourChild", "Your child")
                : t("mobile.edu.family.yourself", "Yourself");
          return (
            <View
              key={l.key}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                paddingVertical: spacing.sm + 2,
                borderBottomWidth: i < learners.length - 1 ? 1 : 0,
                borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
              }}
            >
              <Avatar name={l.name} size={36} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={1}>
                  {name}
                </AppText>
                <AppText tone={l.enrolled ? undefined : "muted"} style={{ fontSize: 13, lineHeight: 17, ...(l.enrolled ? { color: statusColors.success } : null) }}>
                  {status}
                </AppText>
              </View>
              {l.enrolled ? (
                <Button
                  title={t("mobile.edu.family.leaveShort", "Leave")}
                  variant="secondary"
                  size="xs"
                  loading={busy}
                  disabled={!!busyKey && !busy}
                  onPress={() => void quit(l)}
                  accessibilityLabel={l.isChild ? t("mobile.edu.family.leaveA11y", "Take {name} off this course", { name: l.name }) : t("mobile.edu.leave", "Leave course")}
                />
              ) : l.blockedReason ? null : (
                <Button
                  title={t("mobile.edu.family.enrolShort", "Enrol")}
                  icon="check"
                  size="xs"
                  loading={busy}
                  disabled={!!busyKey && !busy}
                  onPress={() => void join(l)}
                  accessibilityLabel={l.isChild ? t("mobile.edu.family.enrolA11y", "Enrol {name}", { name: l.name }) : t("mobile.edu.enrol", "Enrol for free")}
                />
              )}
            </View>
          );
        })}
      </View>

      {item.audience !== "ADULTS" ? (
        <Pressable
          onPress={eduRoutes.family}
          accessibilityRole="link"
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.xs, opacity: pressed ? 0.7 : 1 })}
        >
          <Icon name={hasChildren ? "groups" : "group-add"} size={18} color={colors.textMuted} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
            {hasChildren
              ? t("mobile.edu.family.manageLink", "Manage your children")
              : t("mobile.edu.family.addLink", "Learning for a child? Add them to your family first. Children learn through your account.")}
          </AppText>
          <Icon name="chevron-right" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** "Times are in your time zone. {Teacher} teaches from Lisbon." */
function ZoneNote({ item }: { item: Ed.CourseDetail }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  if (!item.sessions.length) return null;
  const other = differentZone(item.timezone);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
      <Icon name="schedule" size={18} color={colors.textMuted} />
      <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
        {other
          ? t("mobile.edu.zoneNoteOther", "Times are shown in your time zone ({mine}). The teacher's time zone is {theirs}.", {
              mine: zoneCity(deviceTimeZone),
              theirs: item.timezone.replace(/_/g, " "),
            })
          : t("mobile.edu.zoneNoteSame", "Times are shown in your time zone ({mine}), the same as the teacher's.", { mine: zoneCity(deviceTimeZone) })}
      </AppText>
    </View>
  );
}

/** Upcoming classes, then earlier and cancelled ones. */
function Classes({ item }: { item: Ed.CourseDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const upcoming = item.sessions.filter((s) => s.status === "SCHEDULED");
  const earlier = item.sessions.filter((s) => s.status !== "SCHEDULED");

  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.classes", "Classes")} count={item.sessionCount || undefined} />
      {upcoming.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          {upcoming.map((s, i) => (
            <SessionRow key={s.id} session={s} timezone={item.timezone} divider={i < upcoming.length - 1} />
          ))}
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {item.sessions.length ? t("mobile.edu.noUpcoming", "No classes coming up right now.") : t("mobile.edu.noClasses", "The teacher hasn't scheduled any classes yet.")}
        </AppText>
      )}
      {earlier.length ? (
        <>
          <GroupHeading label={t("mobile.edu.earlierClasses", "Earlier and cancelled")} />
          <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
            {earlier.map((s, i) => (
              <SessionRow key={s.id} session={s} timezone={item.timezone} divider={i < earlier.length - 1} compact />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}
