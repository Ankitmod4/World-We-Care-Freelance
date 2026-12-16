/**
 * Class monitoring on an Education course, for reviewers (education.manage):
 *   GET  /api/admin/education/courses/[id]/sessions/[sid]/classroom → AdminClassroomResponse
 *   POST /api/admin/education/courses/[id]/sessions/[sid]/messages/[mid] { action: "hide" | "show" } → the same
 *
 * Pick a class (it opens on the one that's on now, else the latest that has
 * started): who joined it (joined, last seen, in class now, muted or removed
 * by the teacher, with the reason) and its chat, read-only. A message can be
 * hidden from the students or shown again (the teacher's own hiding). While
 * the class is on it refreshes every 20 seconds.
 */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Icon, SelectField, SkeletonRow, StatusPill } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { adminKey, useAdminMutation, useAdminQuery } from "../hooks/use-admin";

type SessionRef = Pick<Ed.AdminCourseDetail["sessions"][number], "id" | "title" | "startsAt" | "durationMin" | "status">;

const id$ = (id: string) => encodeURIComponent(id);
const EARLY_MS = 15 * 60_000;

export const classroomAdmin = {
  get: (courseId: string, sid: string) => api.get<Ed.AdminClassroomResponse>(`/api/admin/education/courses/${id$(courseId)}/sessions/${id$(sid)}/classroom`),
  setHidden: (courseId: string, sid: string, messageId: string, hide: boolean) =>
    api.post<Ed.AdminClassroomResponse>(`/api/admin/education/courses/${id$(courseId)}/sessions/${id$(sid)}/messages/${id$(messageId)}`, { action: hide ? "hide" : "show" }),
};

function firstSession(sessions: readonly SessionRef[]): string {
  const now = Date.now();
  const live = sessions.filter((s) => s.status !== "CANCELLED");
  const on = live.find((s) => {
    const start = new Date(s.startsAt).getTime();
    return now >= start - EARLY_MS && now <= start + s.durationMin * 60_000 + EARLY_MS;
  });
  if (on) return on.id;
  const started = live.filter((s) => new Date(s.startsAt).getTime() <= now);
  return (started[started.length - 1] ?? sessions[0])?.id ?? "";
}

export function ClassMonitor({ courseId, sessions }: { courseId: string; sessions: readonly SessionRef[] }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("admin");
  const t = useT();
  const qc = useQueryClient();
  const [sid, setSid] = useState(() => firstSession(sessions));
  const key = adminKey("education-classroom", courseId, sid);
  // While the class is on: every 20 seconds.
  const [on, setOn] = useState(false);
  const q = useAdminQuery(key, () => classroomAdmin.get(courseId, sid), !!sid, on ? 20_000 : undefined);
  const isOn = !!q.data?.session.isOn && q.data.session.id === sid;
  useEffect(() => setOn(isOn), [isOn]);
  const hide = useAdminMutation((v: { messageId: string; hide: boolean }) => classroomAdmin.setHidden(courseId, sid, v.messageId, v.hide), {
    success: t("mobile.admin.edu.class.saved", "Saved."),
    invalidate: [],
    onSuccess: (r) => qc.setQueryData(key, r),
  });

  if (!sessions.length) return null;
  const d = q.data && q.data.session.id === sid ? q.data : null;

  return (
    <Card>
      <AppText variant="cardTitle">{t("mobile.admin.edu.class.title", "Class monitoring")}</AppText>
      <AppText tone="muted">
        {t("mobile.admin.edu.class.hint", "Who joined each class, and its chat. Hiding a message hides it from the students; the teacher still sees it, marked hidden.")}
      </AppText>
      <SelectField
        label={t("mobile.admin.edu.class.pick", "Class")}
        value={sid}
        options={sessions.map((s) => ({
          value: s.id,
          label: `${t.date(s.startsAt, { dateStyle: "medium", timeStyle: "short" })} · ${s.title}${s.status === "CANCELLED" ? ` (${t("mobile.admin.edu.class.cancelled", "cancelled")})` : ""}`,
        }))}
        onChange={setSid}
      />

      {!d ? (
        q.isError ? (
          <AppText tone="muted">{t("mobile.admin.edu.class.loadFailed", "Couldn't load this class. Pull to refresh.")}</AppText>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        )
      ) : (
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
            {d.session.isOn ? <StatusPill label={t("mobile.admin.edu.class.onNow", "On now")} color={statusColors.success} /> : null}
            {d.session.chatClosed ? <StatusPill label={t("mobile.admin.edu.class.chatClosed", "Chat closed")} color={statusColors.warning} /> : null}
            <AppText tone="muted" style={{ flexShrink: 1 }}>
              {t("mobile.admin.edu.class.counts", "{joined} of {enrolled} joined · {inClass} in class now", {
                joined: t.number(d.attendance.length),
                enrolled: t.number(d.enrolled),
                inClass: t.number(d.inClass),
              })}
            </AppText>
          </View>

          <AppText variant="label">{t("mobile.admin.edu.class.attendance", "Attendance")}</AppText>
          {d.attendance.length === 0 ? <AppText tone="muted">{t("mobile.admin.edu.class.nobody", "Nobody joined this class.")}</AppText> : null}
          {d.attendance.map((p) => (
            <View key={p.enrollmentId} style={{ gap: 3, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs + 2 }}>
                <AppText style={{ fontWeight: "700", flexShrink: 1 }}>{p.name}</AppText>
                {p.parentName ? <AppText tone="muted">{t("mobile.admin.edu.class.childOf", "{parent}'s child", { parent: p.parentName })}</AppText> : null}
                {p.inClass ? <StatusPill label={t("mobile.admin.edu.class.inClass", "In class")} color={statusColors.success} /> : null}
                {p.handRaisedAt ? <StatusPill label={t("mobile.admin.edu.class.hand", "Hand raised")} color={statusColors.gold} /> : null}
                {p.muted ? <StatusPill label={t("mobile.admin.edu.class.muted", "Muted")} color={statusColors.warning} /> : null}
                {p.removed ? <StatusPill label={t("mobile.admin.edu.class.removed", "Removed")} color={statusColors.danger} /> : null}
              </View>
              <AppText variant="caption" tone="muted">
                {[
                  t("mobile.admin.edu.class.joined", "Joined {when}", { when: t.date(p.joinedAt, { timeStyle: "short" }) }),
                  p.lastSeenAt ? t("mobile.admin.edu.class.lastSeen", "last seen {ago}", { ago: timeAgo(p.lastSeenAt) }) : null,
                  p.removedAt ? t("mobile.admin.edu.class.removedAgo", "removed {ago}", { ago: timeAgo(p.removedAt) }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </AppText>
              {p.removedReason ? <AppText selectable>{t("mobile.admin.edu.class.reason", "Reason: {reason}", { reason: p.removedReason })}</AppText> : null}
            </View>
          ))}

          <AppText variant="label">{t("mobile.admin.edu.class.chat", "Class chat ({count})", { count: t.number(d.messages.length) })}</AppText>
          {d.messages.length === 0 ? <AppText tone="muted">{t("mobile.admin.edu.class.noMessages", "No messages in this class.")}</AppText> : null}
          {d.messages.map((m) => (
            <View
              key={m.id}
              style={{
                gap: 3,
                padding: spacing.sm + 2,
                borderRadius: radius.md,
                borderWidth: 1,
                borderStyle: m.hidden ? "dashed" : "solid",
                borderColor: colors.borderSoft,
                opacity: m.hidden ? 0.75 : 1,
              }}
            >
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs + 2 }}>
                <AppText style={{ fontWeight: "700", flexShrink: 1 }}>{m.authorName}</AppText>
                {m.isTeacher ? <StatusPill label={t("mobile.admin.edu.class.teacher", "Teacher")} color={statusColors.gold} /> : null}
                {m.kind === "QUESTION" ? (
                  <StatusPill
                    label={m.answered ? t("mobile.admin.edu.class.answered", "Answered") : t("mobile.admin.edu.class.question", "Question")}
                    color={m.answered ? statusColors.success : statusColors.warning}
                  />
                ) : null}
                {m.hidden ? <StatusPill label={t("mobile.admin.edu.class.hidden", "Hidden")} color={statusColors.neutral} /> : null}
              </View>
              <AppText selectable>{m.body}</AppText>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Icon name="schedule" size={14} color={colors.textMuted} />
                <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
                  {t.date(m.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                </AppText>
                <Button
                  title={m.hidden ? t("mobile.admin.edu.class.show", "Show again") : t("mobile.admin.edu.class.hide", "Hide")}
                  icon={m.hidden ? "visibility" : "visibility-off"}
                  size="xs"
                  variant="tonal"
                  color={a.color}
                  textColor={a.text}
                  loading={hide.isPending && hide.variables?.messageId === m.id}
                  disabled={hide.isPending}
                  onPress={() => hide.mutate({ messageId: m.id, hide: !m.hidden })}
                />
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}
