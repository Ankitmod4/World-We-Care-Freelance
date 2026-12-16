/**
 * Teacher profile changes (education.manage). When a verified teacher edits
 * their public teacher profile it goes live at once; it then waits here.
 * Each card shows the changed fields, as the team last saw them and as they
 * are now. "Looks fine" clears it; "Put it back" restores the earlier version
 * and tells the teacher why (reason 5+ characters).
 *
 * Each decision sends the version on screen (`changedAt`): if the teacher has
 * changed it again meanwhile, the server says so and the list reloads.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { adminKey, eduModerationAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, EmptyState, ErrorView, LoadingView, Pager, PageList, StatusPill, promptText, toast } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const PER_PAGE = 20;
/** "Put it back" needs a reason this long; the teacher reads it. */
const REVERT_MIN = 5;

export default function AdminTeacherProfileChanges() {
  const { spacing, colors, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const allowed = useAdminCan("education");
  const canSeeMember = useAdminCan("members");
  const [page, setPage] = useState(1);
  const key = adminKey("education-teacher-changes", page);
  const list = useAdminQuery(key, () => eduModerationAdmin.teacherChanges(page, PER_PAGE), allowed);

  const FIELD: Record<Ed.TeacherProfileField, string> = {
    headline: t("mobile.admin.edu.teachers.fHeadline", "Headline"),
    bio: t("mobile.admin.edu.teachers.fBio", "About"),
    subjects: t("mobile.admin.edu.teachers.fSubjects", "Subjects"),
    languages: t("mobile.admin.edu.teachers.fLanguages", "Languages"),
    timezone: t("mobile.admin.edu.teachers.fTimezone", "Time zone"),
    website: t("mobile.admin.edu.teachers.fWebsite", "Website"),
    qualifications: t("mobile.admin.edu.teachers.fQualifications", "Qualifications"),
    experienceYears: t("mobile.admin.edu.teachers.fExperience", "Years teaching"),
  };

  // Someone else decided, or the teacher changed it again: show where it stands now.
  const reloadOnConflict = (e: unknown) => {
    if (isApiError(e) && e.status === 409) void list.refetch();
    throw e;
  };
  const decide = useAdminMutation(
    (v: { userId: string; body: Ed.TeacherProfileDecisionRequest }) => eduModerationAdmin.decideTeacherProfile(v.userId, v.body).catch(reloadOnConflict),
    {
      success: (r) =>
        r.history[0]?.action === "TEACHER_PROFILE_REVERTED"
          ? t("mobile.admin.edu.teachers.reverted", "Put back. {name} has been told why.", { name: r.teacher.name })
          : t("mobile.admin.edu.teachers.approved", "Marked as fine."),
      invalidate: [["admin", "education-teacher-changes"], ["admin", "dashboard"], ["admin", "education-teacher-count"]],
    },
  );

  const revert = async (item: Ed.TeacherProfileChangeItem) => {
    let initial = "";
    for (;;) {
      const text = await promptText({
        title: t("mobile.admin.edu.teachers.revertTitle", "Put {name}'s profile back?", { name: item.teacher.name }),
        message: t(
          "mobile.admin.edu.teachers.revertMessage",
          "Every field in this change goes back to how it was before. The teacher is told, with your reason, and can edit it again.",
        ),
        confirmText: t("mobile.admin.edu.teachers.revert", "Put it back"),
        placeholder: t("mobile.admin.edu.teachers.revertPlaceholder", "Reason (the teacher reads this)"),
        required: true,
        destructive: true,
        multiline: true,
        maxLength: 1000,
        initial,
      });
      if (text === null) return;
      if (text.trim().length < REVERT_MIN) {
        toast(t("mobile.admin.edu.teachers.reasonShort", "Write at least {min} characters. The teacher reads this.", { min: t.number(REVERT_MIN) }), "error");
        initial = text;
        continue;
      }
      decide.mutate({ userId: item.teacher.id, body: { decision: "revert", reason: text.trim(), changedAt: item.changedAt } });
      return;
    }
  };

  const value = (v: string | number | null) =>
    v === null || v === "" ? (
      <AppText tone="muted" style={{ fontStyle: "italic" }}>
        {t("mobile.admin.edu.teachers.empty", "(empty)")}
      </AppText>
    ) : (
      <AppText selectable>{String(v)}</AppText>
    );

  const d = list.data;
  const pageCount = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.perPage))) : 1;

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.edu.teachers.title", "Teacher profile changes")}
      subtitle={
        d && d.total > 0
          ? t.plural("mobile.admin.edu.teachers.subtitleCount", d.total, { one: "{count} to look at", other: "{count} to look at" })
          : t("mobile.admin.edu.teachers.subtitle", "Already live; check them or put them back")
      }
      back
      data={allowed ? (d?.items ?? []) : []}
      keyExtractor={(x) => `${x.teacher.id}:${x.changedAt ?? ""}`}
      renderItem={({ item }) => {
        const busy = decide.isPending && decide.variables?.userId === item.teacher.id;
        return (
          <Card color={statusColors.warning}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <Avatar uri={item.teacher.avatarUrl} name={item.teacher.name} size={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="label" numberOfLines={2}>
                  {item.teacher.name}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {item.changedAt ? t("mobile.admin.edu.teachers.changedAgo", "changed {when}", { when: timeAgo(item.changedAt) }) : item.teacher.email}
                </AppText>
              </View>
            </View>
            {item.changes.map((c) => (
              <View key={c.field} style={{ gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
                <StatusPill label={FIELD[c.field]} color={a.color} />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                  <View style={{ flexGrow: 1, flexBasis: 220, gap: 2, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}>
                    <AppText variant="caption" tone="muted">
                      {t("mobile.admin.edu.teachers.before", "Before")}
                    </AppText>
                    {value(c.before)}
                  </View>
                  <View style={{ flexGrow: 1, flexBasis: 220, gap: 2, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: statusColors.warning }}>
                    <AppText variant="caption" style={{ color: statusColors.warning }}>
                      {t("mobile.admin.edu.teachers.after", "Now live")}
                    </AppText>
                    {value(c.after)}
                  </View>
                </View>
              </View>
            ))}
            {item.changes.length === 0 ? (
              <AppText tone="muted">{t("mobile.admin.edu.teachers.noFieldChanges", "Nothing differs from the earlier version any more.")}</AppText>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Button
                title={t("mobile.admin.edu.teachers.approve", "Looks fine")}
                icon="check"
                size="sm"
                color={statusColors.success}
                loading={busy && decide.variables?.body.decision === "approve"}
                disabled={decide.isPending}
                onPress={() => decide.mutate({ userId: item.teacher.id, body: { decision: "approve", changedAt: item.changedAt } })}
              />
              <Button
                title={t("mobile.admin.edu.teachers.revert", "Put it back")}
                icon="undo"
                size="sm"
                variant="danger"
                loading={busy && decide.variables?.body.decision === "revert"}
                disabled={decide.isPending}
                onPress={() => void revert(item)}
              />
              {canSeeMember ? (
                <Button
                  title={t("mobile.admin.edu.teachers.member", "Member page")}
                  icon="person-outline"
                  size="sm"
                  variant="ghost"
                  textColor={a.text}
                  onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: item.teacher.id } })}
                />
              ) : null}
            </View>
          </Card>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        !allowed ? (
          <EmptyState emoji="🔒" title={t("mobile.admin.edu.teachers.noAccess", "Only the Education team can review teacher profiles")} color={a.color} />
        ) : list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <EmptyState
            emoji="✅"
            title={t("mobile.admin.edu.teachers.emptyTitle", "Nothing to look at")}
            message={t("mobile.admin.edu.teachers.emptyMessage", "When a verified teacher edits their public profile, the change waits here for a look.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d && allowed ? <Pager page={d.page} pageCount={pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
