/**
 * Who joined one class (the teacher): GET …/sessions/[sid]/attendance →
 * { enrolled, attended }. "3 of 12 enrolled joined", then each learner with
 * when they joined. A child shows their age and parent (children have no
 * account; the parent is who the teacher deals with).
 */
import { View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Avatar, ErrorView, LoadingView } from "@/ui";
import { useAttendance } from "../api";
import { classDay } from "../format";

export interface AttendancePanelProps {
  courseId: string;
  sessionId: string;
}

export function AttendancePanel({ courseId, sessionId }: AttendancePanelProps) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const q = useAttendance(courseId, sessionId);

  if (q.isPending) return <LoadingView />;
  if (q.isError) return <ErrorView error={q.error} onRetry={() => void q.refetch()} />;

  const { attended, enrolled } = q.data;
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "600" }} accessibilityRole="header">
        {t.plural("mobile.edu.class.attendedOf", enrolled, { one: "{joined} of {count} enrolled joined", other: "{joined} of {count} enrolled joined" }, { joined: t.number(attended.length) })}
      </AppText>
      {attended.length ? (
        attended.map((a, i) => {
          const parent = a.parent;
          const child = parent
            ? [
                a.childAge !== null ? t("mobile.edu.family.childAge", "Child, age {age}", { age: t.number(a.childAge) }) : t("mobile.edu.family.child", "Child"),
                t("mobile.edu.family.parentLabel", "parent: {name}", { name: parent.name }),
              ].join(" · ")
            : null;
          return (
            <View
              key={a.enrollmentId}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm + 2,
                paddingVertical: spacing.xs + 2,
                borderBottomWidth: i < attended.length - 1 ? 1 : 0,
                borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
              }}
            >
              <Avatar name={a.name} size={30} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }} numberOfLines={1}>
                  {a.name}
                </AppText>
                {child ? (
                  <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }} numberOfLines={2}>
                    {child}
                  </AppText>
                ) : null}
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                  {t("mobile.edu.class.joinedAt", "Joined {when}", { when: classDay(t, a.joinedAt) })}
                </AppText>
              </View>
            </View>
          );
        })
      ) : (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.class.nobodyJoined", "Nobody has joined this class yet.")}
        </AppText>
      )}
    </View>
  );
}
