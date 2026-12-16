/**
 * One Education course, for reviewers (education.manage): the course, the
 * decisions the server allows (`actions`), the teacher's verification, the
 * classes, enrolment counts and the history. The decision answers with the
 * whole course, which replaces the cached copy.
 *
 * REASONS. Sending a course back or taking it down needs a reason of 5+
 * characters; the teacher reads it. Restoring takes an optional note for
 * the history.
 *
 * CHILDREN. A course for teens, children or all ages needs a teacher
 * verified to work with children: the screen warns when they aren't.
 *
 * LEARNING MATERIAL. Each piece opens in the browser (a file through a
 * five-minute link, recorded in the audit log). Removing one needs a reason
 * of 3+ characters; the course reloads afterwards.
 */
import { View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQueryClient } from "@tanstack/react-query";
import {
  adminKey,
  audienceNeedsChildren,
  COURSE_AUDIENCE,
  COURSE_DECISION,
  COURSE_ENROLLMENT_STATUS,
  COURSE_HISTORY_ACTION,
  COURSE_LEVEL,
  COURSE_SESSION_STATUS,
  COURSE_STATUS,
  coursesAdmin,
  CourseReviewsLink,
  humanize,
  TEACHER_VERIFICATION,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
} from "@/features/admin";
import { ClassMonitor } from "@/features/admin/components/ClassMonitor";
import { linkHost, materialLook, materialType, useMaterialSize } from "@/features/education";
import { buildUrl, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, type ButtonProps, Card, ErrorView, Icon, IconTile, LoadingView, Page, promptText, StatusPill, toast } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const REASON_MIN = 5;
/** Removing learning material needs a reason this long. */
const MATERIAL_REASON_MIN = 3;
const MAX_TEXT = 2000;

type Session = Ed.AdminCourseDetail["sessions"][number];

const ENROLLMENT_ORDER: readonly Ed.EnrollmentStatus[] = ["ACTIVE", "CANCELLED", "REMOVED"];

interface AskOptions {
  title: string;
  message: string;
  confirmText: string;
  /** 0 = optional. */
  min: number;
  tooShort?: string;
  destructive?: boolean;
  placeholder?: string;
}

/** promptText that insists on `min` characters; null when cancelled, "" when optional and left empty. */
async function askReason(o: AskOptions): Promise<string | null> {
  let initial = "";
  for (;;) {
    const text = await promptText({
      title: o.title,
      message: o.message,
      confirmText: o.confirmText,
      required: o.min > 0,
      destructive: o.destructive,
      placeholder: o.placeholder,
      multiline: true,
      maxLength: MAX_TEXT,
      initial,
    });
    if (text === null) return null;
    const v = text.trim();
    if (o.min > 0 && v.length < o.min) {
      if (o.tooShort) toast(o.tooShort, "error");
      initial = text;
      continue;
    }
    return v;
  }
}

/** The server sends SCHEDULED for a class that has already ended; show it as done. */
function sessionStatus(s: Session): Ed.SessionStatus {
  if (s.status === "SCHEDULED" && new Date(s.startsAt).getTime() + s.durationMin * 60_000 < Date.now()) return "COMPLETED";
  return s.status;
}

export default function AdminEducationCourseDetail() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const canSeeMember = useAdminCan("members");
  const canSeeVerification = useAdminCan("verifications");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const key = adminKey("education-course", id);
  const q = useAdminQuery(key, () => coursesAdmin.get(id));
  const qc = useQueryClient();

  const lists = [["admin", "education-courses"], ["admin", "categories", "course"], ["admin", "dashboard"]];
  // Someone else may have acted first: show where it stands now.
  const refetchOnConflict = (e: unknown) => {
    if (isApiError(e) && (e.status === 400 || e.status === 409)) void q.refetch();
    throw e;
  };

  const decide = useAdminMutation((b: Ed.CourseDecisionRequest) => coursesAdmin.decide(id, b).catch(refetchOnConflict), {
    success: (r) => t("mobile.admin.edu.decided", "Saved. It's now: {status}", { status: t.msg(COURSE_STATUS[r.item.status].label) }),
    invalidate: lists,
    onSuccess: (r) => qc.setQueryData(key, r),
  });

  // A file opens through a five-minute signed link (recorded in the audit log); a link opens as it is.
  const openMaterial = useAdminMutation(
    async (m: Ed.Material) => {
      const url = m.kind === "LINK" ? (m.url ?? "") : (await coursesAdmin.materialLink(id, m.id)).url;
      if (url) await WebBrowser.openBrowserAsync(/^https?:\/\//i.test(url) ? url : buildUrl(url));
    },
    { invalidate: [] },
  );
  const removeMaterial = useAdminMutation((v: { materialId: string; reason: string }) => coursesAdmin.removeMaterial(id, v.materialId, v.reason), {
    success: t("mobile.admin.edu.materialRemoved", "Material removed."),
    invalidate: [],
    onSuccess: () => void q.refetch(),
  });
  const size = useMaterialSize();

  if (q.isPending) return <LoadingView />;
  const d = q.data;
  if (!d) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;
  const { item, teacherVerification: tv } = d;
  const st = COURSE_STATUS[item.status];
  const aud = COURSE_AUDIENCE[item.audience];
  const busy = decide.isPending;
  const childrenRisk = audienceNeedsChildren(item.audience) && !tv?.worksWithChildren;
  const notVerified = !tv || tv.status !== "APPROVED";
  const tvLook = tv ? TEACHER_VERIFICATION[tv.status] : null;
  const enrolLines = ENROLLMENT_ORDER.filter((s) => (d.enrollments[s] ?? 0) > 0);
  const tooShort = t("mobile.admin.edu.reasonTooShort", "Write at least {min} characters. The teacher reads this.", { min: t.number(REASON_MIN) });

  /* ── actions ── */

  const runDecision = async (decision: Ed.CourseDecision) => {
    if (decision === "approve") {
      decide.mutate({ decision });
      return;
    }
    const text =
      decision === "reject"
        ? await askReason({
            title: t("mobile.admin.edu.rejectTitle", "Send this course back?"),
            message: t("mobile.admin.edu.rejectMessage", "The teacher is told what to change, with this note, and can send it again."),
            confirmText: t.msg(COURSE_DECISION.reject),
            placeholder: t("mobile.admin.edu.rejectPlaceholder", "What needs to change"),
            min: REASON_MIN,
            tooShort,
          })
        : decision === "remove"
          ? await askReason({
              title: t("mobile.admin.edu.removeTitle", "Take this course down?"),
              message: t("mobile.admin.edu.removeMessage", "It disappears for members. The teacher is told, with this reason, and enrolled students are told it's no longer available."),
              confirmText: t.msg(COURSE_DECISION.remove),
              min: REASON_MIN,
              tooShort,
              destructive: true,
            })
          : await askReason({
              title: t("mobile.admin.edu.restoreTitle", "Put it back up?"),
              message: item.publishedAt
                ? t("mobile.admin.edu.restoreMessagePublished", "It's published again and the teacher is told. A note for the history (optional).")
                : t("mobile.admin.edu.restoreMessagePending", "It goes back to the review queue and the teacher is told. A note for the history (optional)."),
              confirmText: t.msg(COURSE_DECISION.restore),
              min: 0,
            });
    if (text === null) return;
    decide.mutate({ decision, ...(text ? { reason: text } : {}) });
  };

  const decisionButton = (decision: Ed.CourseDecision) => {
    const look: Pick<ButtonProps, "icon" | "variant" | "color" | "textColor"> =
      decision === "approve"
        ? { icon: "check", color: statusColors.success }
        : decision === "restore"
          ? { icon: "restore", color: statusColors.success }
          : decision === "reject"
            ? { icon: "undo", variant: "tonal", color: a.color, textColor: a.text }
            : { icon: "remove-circle-outline", variant: "danger" };
    return (
      <Button
        key={decision}
        size="sm"
        title={t.msg(COURSE_DECISION[decision])}
        {...look}
        disabled={busy}
        loading={busy && decide.variables?.decision === decision}
        onPress={() => void runDecision(decision)}
      />
    );
  };

  const dropMaterial = async (m: Ed.Material) => {
    const reason = await askReason({
      title: t("mobile.admin.edu.materialRemoveTitle", "Remove “{title}”?", { title: m.title }),
      message: t("mobile.admin.edu.materialRemoveMessage", "The teacher and the students won't see it any more. The reason is kept in the audit log."),
      confirmText: t("mobile.admin.edu.materialRemove", "Remove"),
      placeholder: t("mobile.admin.edu.materialRemovePlaceholder", "Why it's being removed"),
      min: MATERIAL_REASON_MIN,
      tooShort: t("mobile.admin.edu.materialReasonTooShort", "Write at least {min} characters.", { min: t.number(MATERIAL_REASON_MIN) }),
      destructive: true,
    });
    if (reason === null) return;
    removeMaterial.mutate({ materialId: m.id, reason });
  };

  /* ── pieces ── */

  const materialRow = (m: Ed.Material) => {
    const look = materialLook(materialType(m));
    const meta = [
      t.msg(look.label),
      m.kind === "LINK" ? linkHost(m.url) : m.bytes ? size(m.bytes) : null,
      m.session ? t("mobile.admin.edu.materialForClass", "for “{title}”", { title: m.session.title }) : null,
      timeAgo(m.createdAt),
    ]
      .filter(Boolean)
      .join(" · ");
    const opening = openMaterial.isPending && openMaterial.variables?.id === m.id;
    const removing = removeMaterial.isPending && removeMaterial.variables?.materialId === m.id;
    return (
      <View key={m.id} style={{ gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <IconTile icon={look.icon} size={36} />
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText variant="label" selectable>
              {m.title}
            </AppText>
            {m.note ? <AppText selectable>{m.note}</AppText> : null}
            <AppText variant="caption" tone="muted">
              {meta}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button
            title={t("mobile.admin.edu.materialOpen", "Open")}
            icon="open-in-new"
            size="sm"
            variant="tonal"
            color={a.color}
            textColor={a.text}
            loading={opening}
            disabled={openMaterial.isPending}
            onPress={() => openMaterial.mutate(m)}
            accessibilityLabel={t("mobile.admin.edu.materialOpenA11y", "Open {title}", { title: m.title })}
          />
          <Button
            title={t("mobile.admin.edu.materialRemove", "Remove")}
            icon="delete-outline"
            size="sm"
            variant="danger"
            loading={removing}
            disabled={removeMaterial.isPending}
            onPress={() => void dropMaterial(m)}
            accessibilityLabel={t("mobile.admin.edu.materialRemoveA11y", "Remove {title}", { title: m.title })}
          />
        </View>
      </View>
    );
  };

  const sessionRow = (s: Session) => {
    const ss = COURSE_SESSION_STATUS[sessionStatus(s)];
    return (
      <View key={s.id} style={{ gap: spacing.xxs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <AppText variant="label">{s.title}</AppText>
          <StatusPill label={t.msg(ss.label)} color={ss.color} />
        </View>
        <AppText variant="caption" tone="muted">
          {[
            t.date(s.startsAt, { dateStyle: "medium", timeStyle: "short" }),
            t.plural("mobile.admin.edu.minutes", s.durationMin, { one: "{count} minute", other: "{count} minutes" }),
          ].join(" · ")}
        </AppText>
        {s.cancelledReason ? <AppText tone="muted">{t("mobile.admin.edu.cancelledReason", "Cancelled: “{reason}”", { reason: s.cancelledReason })}</AppText> : null}
      </View>
    );
  };

  return (
    <Page area="admin" title={t("mobile.admin.edu.detailTitle", "Course")} subtitle={`${item.teacher.name} · ${timeAgo(item.createdAt)}`} back>
      <Card color={st.color} tinted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={t.msg(st.label)} color={st.color} />
          <StatusPill emoji={aud.emoji} label={t.msg(aud.label)} color={audienceNeedsChildren(item.audience) ? statusColors.warning : a.color} />
          <StatusPill label={t.msg(COURSE_LEVEL[item.level])} color={a.color} />
          {item.category ? <StatusPill emoji={item.category.emoji ?? undefined} label={item.category.name} color={a.color} /> : null}
        </View>
        <AppText variant="cardTitle" selectable>
          {item.title}
        </AppText>
        <AppText variant="caption" tone="muted">
          {[
            t("mobile.admin.edu.createdOn", "Created {date}", { date: t.date(item.createdAt, { dateStyle: "medium", timeStyle: "short" }) }),
            item.submittedAt ? t("mobile.admin.edu.submittedAgo", "sent {when}", { when: timeAgo(item.submittedAt) }) : null,
            item.publishedAt ? t("mobile.admin.edu.publishedAgo", "published {when}", { when: timeAgo(item.publishedAt) }) : null,
            item.reviewedAt ? t("mobile.admin.edu.reviewedAgo", "reviewed {when}", { when: timeAgo(item.reviewedAt) }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
        {item.reviewNote ? (
          <View style={{ gap: spacing.xxs }}>
            <AppText variant="caption" tone="muted">
              {item.status === "REMOVED"
                ? t("mobile.admin.edu.removedNoteLabel", "Reason the teacher was given")
                : t("mobile.admin.edu.reviewNoteLabel", "Note the teacher was given")}
            </AppText>
            <AppText selectable>{item.reviewNote}</AppText>
          </View>
        ) : null}
        {childrenRisk ? (
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
            <Icon name="warning-amber" size={18} color={statusColors.warning} />
            <AppText style={{ flex: 1 }}>
              {t(
                "mobile.admin.edu.childrenWarning",
                "This course is for {audience}, but the teacher isn't verified to work with children. Check their verification before publishing.",
                { audience: t.msg(aud.label) },
              )}
            </AppText>
          </View>
        ) : null}
        {d.actions.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>{d.actions.map(decisionButton)}</View> : null}
      </Card>

      <Card color={childrenRisk || notVerified ? statusColors.warning : undefined}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="person-outline" size={18} color={a.text} />
          <AppText variant="label" style={{ flex: 1 }}>
            {item.teacher.name}
          </AppText>
          {canSeeMember ? (
            <Button
              title={t("mobile.admin.edu.openMember", "Member page")}
              icon="open-in-new"
              size="sm"
              variant="ghost"
              color={a.text}
              onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: item.teacher.id } })}
            />
          ) : null}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          {tvLook ? (
            <StatusPill label={t.msg(tvLook.label)} color={tvLook.color} />
          ) : (
            <StatusPill label={t("mobile.admin.edu.verifNone", "No teacher verification")} color={statusColors.danger} />
          )}
          {tv ? (
            <StatusPill
              emoji={tv.worksWithChildren ? "🧒" : undefined}
              label={tv.worksWithChildren ? t("mobile.admin.edu.worksWithChildren", "Works with children") : t("mobile.admin.edu.notWithChildren", "Not verified for children")}
              color={tv.worksWithChildren ? statusColors.success : audienceNeedsChildren(item.audience) ? statusColors.warning : statusColors.neutral}
            />
          ) : null}
        </View>
        {tv?.subjects ? <AppText tone="muted">{t("mobile.admin.edu.verifSubjects", "Subjects: {subjects}", { subjects: tv.subjects })}</AppText> : null}
        {tv?.decidedAt ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.edu.verifDecided", "Decided {when}", { when: timeAgo(tv.decidedAt) })}
          </AppText>
        ) : null}
        {tv && canSeeVerification ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Button
              title={t("mobile.admin.edu.openVerification", "Open verification")}
              icon="verified-user"
              size="sm"
              variant="tonal"
              color={a.color}
              textColor={a.text}
              onPress={() => router.push({ pathname: "/admin/verifications/[id]", params: { id: tv.id } })}
            />
          </View>
        ) : null}
      </Card>

      <Card>
        {item.coverUrl ? (
          <Image
            source={mediaUrl(item.coverUrl)}
            style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 320, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
            contentFit="cover"
            accessibilityLabel={t("mobile.admin.edu.coverA11y", "Course cover")}
          />
        ) : null}
        <AppText variant="label" selectable>
          {item.summary}
        </AppText>
        <AppText selectable>{item.description}</AppText>
        <AppText variant="caption" tone="muted">
          {[
            t("mobile.admin.edu.language", "Taught in {language}", { language: item.language }),
            item.maxStudents
              ? t("mobile.admin.edu.maxStudents", "up to {count} students", { count: t.number(item.maxStudents) })
              : t("mobile.admin.edu.noLimit", "no student limit"),
            t("mobile.admin.edu.timezone", "times in {zone}", { zone: item.timezone }),
          ].join(" · ")}
        </AppText>
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.edu.studentsTitle", "Students")}</AppText>
        {enrolLines.length === 0 ? (
          <AppText tone="muted">{t("mobile.admin.edu.noStudents", "Nobody has enrolled yet.")}</AppText>
        ) : (
          <AppText>{enrolLines.map((s) => t.msg(COURSE_ENROLLMENT_STATUS[s], { count: t.number(d.enrollments[s] ?? 0) })).join(" · ")}</AppText>
        )}
        {d.childEnrollments > 0 ? (
          <AppText tone="muted">
            {t.plural("mobile.admin.edu.childEnrollments", d.childEnrollments, { one: "{count} child enrolled by a parent", other: "{count} children enrolled by parents" })}
          </AppText>
        ) : null}
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.edu.classesTitle", "Classes ({count})", { count: t.number(d.sessions.length) })}</AppText>
        {d.sessions.length === 0 ? <AppText tone="muted">{t("mobile.admin.edu.noClasses", "No classes scheduled yet.")}</AppText> : null}
        {d.sessions.map(sessionRow)}
      </Card>

      <ClassMonitor courseId={item.id} sessions={d.sessions} />

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.edu.materialsTitle", "Learning material ({count})", { count: t.number((d.materials ?? []).length) })}</AppText>
        {(d.materials ?? []).length === 0 ? <AppText tone="muted">{t("mobile.admin.edu.noMaterials", "The teacher hasn't added any material.")}</AppText> : null}
        {(d.materials ?? []).map(materialRow)}
      </Card>

      <CourseReviewsLink courseId={item.id} title={item.title} />

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.edu.historyTitle", "History")}</AppText>
        {d.history.length === 0 ? <AppText tone="muted">{t("mobile.admin.edu.noHistory", "No reviewer has acted on it yet.")}</AppText> : null}
        {d.history.map((h) => {
          const label = COURSE_HISTORY_ACTION[h.action];
          return (
            <View key={h.id} style={{ flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <Icon name="schedule" size={18} color={a.text} />
              <View style={{ flex: 1, gap: spacing.xxs }}>
                <AppText>
                  <AppText style={{ fontWeight: "700" }}>{label ? t.msg(label) : humanize(h.action)}</AppText>
                  {` · ${h.adminName}`}
                </AppText>
                {h.reason ? <AppText selectable>{`“${h.reason}”`}</AppText> : null}
                <AppText variant="caption" tone="muted">
                  {`${t.date(h.createdAt, { dateStyle: "medium", timeStyle: "short" })} · ${timeAgo(h.createdAt)}`}
                </AppText>
              </View>
            </View>
          );
        })}
      </Card>
    </Page>
  );
}
