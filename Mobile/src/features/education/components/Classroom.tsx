/**
 * How to join a class (Education part 4), under a class row for its teacher
 * and enrolled learners (`session.classroom` is null for everyone else):
 * the linked live broadcast (with LIVE while it's on air) and/or the video
 * meeting, then "Join class" from 15 minutes before the start to 15 minutes
 * after the end (`classroom.joinOpen`), or when you can join.
 *
 * Joining (POST …/sessions/[sid]/join) records attendance and says where to
 * go: "/live/<slug>" opens the app's live screen, a meeting link opens
 * outside the app (Zoom, Meet… open their own app when installed). With
 * several enrolled learners (you and your children), it asks who is joining.
 * The teacher can join any time, to test it.
 *
 * The two-way classroom (LiveKit) is pending; until then a class without a
 * broadcast or a meeting link says the teacher will add one.
 */
import type { ReactNode } from "react";
import { Linking, View } from "react-native";
import { router, type Href } from "expo-router";
import { LivePill } from "@/features/live";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { openOnWeb, openWebPath } from "@/lib/utils/web-path";
import { useTheme } from "@/theme";
import { AppText, Button, Icon, SelectField, toast, type IconName } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useJoinClass } from "../api";

/** Someone in the family who can join: "self" or a child's id, and the name to show. */
export interface ClassLearner {
  key: string;
  name: string;
}

export interface ClassroomPanelProps {
  courseId: string;
  session: Pick<Ed.Session, "id" | "title" | "status" | "classroom">;
  /** The enrolled learners (empty for the teacher). With more than one, "Join class" asks who is joining. */
  learners?: readonly ClassLearner[];
  /** The course's teacher: may join any time to test the class. */
  isTeacher?: boolean;
}

/** Whether a class has a classroom to show: yours to see, not cancelled, and not long over. */
export function hasClassroom(s: Pick<Ed.Session, "status" | "classroom">): boolean {
  return !!s.classroom && s.status !== "CANCELLED" && (s.status !== "COMPLETED" || s.classroom.joinOpen);
}

/** Goes where the join answer says: the app's live screen or the meeting link. */
export function openClassroom(res: Ed.JoinResponse) {
  if (res.kind === "live") {
    const slug = res.url.match(/^\/live\/([^/?#]+)/)?.[1];
    if (slug) router.push(`/live/${slug}` as Href);
    else openWebPath(res.url);
    return;
  }
  Linking.openURL(res.url).catch(() => openOnWeb(res.url));
}

export function ClassroomPanel({ courseId, session: s, learners = [], isTeacher = false }: ClassroomPanelProps) {
  const { spacing } = useTheme();
  const t = useT();
  const join = useJoinClass(courseId);
  const room = s.classroom;
  if (!room || !hasClassroom(s)) return null;

  const stream = room.liveStream;
  const hasWay = !!stream || !!room.meetingUrl;
  const canJoin = hasWay && (room.joinOpen || isTeacher);
  const ask = !isTeacher && learners.length > 1;

  const go = (learner?: string) => {
    if (join.isPending) return;
    join.mutate(
      { sessionId: s.id, learner },
      {
        onSuccess: openClassroom,
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  const joinButton = (onPress: () => void) => (
    <Button
      title={t("mobile.edu.class.join", "Join class")}
      icon="login"
      size="xs"
      loading={join.isPending}
      onPress={onPress}
      accessibilityLabel={t("mobile.edu.class.joinA11y", "Join {title}", { title: s.title })}
      style={{ alignSelf: "flex-start" }}
    />
  );

  return (
    <View style={{ gap: spacing.xs + 2 }}>
      {stream ? (
        <WayLine icon="live-tv" label={t("mobile.edu.class.liveBroadcast", "Live broadcast")} detail={stream.title}>
          {stream.status === "LIVE" ? <LivePill small /> : null}
        </WayLine>
      ) : null}
      {room.meetingUrl ? <WayLine icon="videocam" label={t("mobile.edu.class.videoMeeting", "Video meeting")} /> : null}
      {!hasWay ? (
        <WayLine
          icon="info-outline"
          muted
          label={
            isTeacher
              ? t("mobile.edu.class.noWayTeacher", "Add a meeting link or link one of your broadcasts so your students can join.")
              : t("mobile.edu.class.noWayYet", "The teacher will add how to join before the class.")
          }
        />
      ) : null}

      {canJoin ? (
        ask ? (
          <SelectField
            label={t("mobile.edu.class.whoJoins", "Who is joining?")}
            value=""
            options={learners.map((l) => ({ value: l.key, label: l.name }))}
            onChange={(key) => go(key)}
            trigger={(open) => joinButton(open)}
          />
        ) : (
          joinButton(() => go(isTeacher ? undefined : learners[0]?.key))
        )
      ) : null}

      {hasWay && !room.joinOpen ? (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {isTeacher
            ? t("mobile.edu.class.teacherTestHint", "Students can join from 15 minutes before the start. You can join now to test it.")
            : t("mobile.edu.class.joinFrom", "You can join from 15 minutes before the start")}
        </AppText>
      ) : null}
    </View>
  );
}

/** "Live broadcast · title [LIVE]" or "Video meeting". */
function WayLine({ icon, label, detail, muted, children }: { icon: IconName; label: string; detail?: string; muted?: boolean; children?: ReactNode }) {
  const { colors, spacing, gold } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <Icon name={icon} size={16} color={muted ? colors.textMuted : gold} />
      <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.xs + 2, rowGap: 2 }}>
        <AppText tone={muted ? "muted" : undefined} style={{ fontSize: 13, lineHeight: 18, fontWeight: muted ? undefined : "600" }}>
          {label}
        </AppText>
        {detail ? (
          <AppText tone="muted" style={{ flexShrink: 1, fontSize: 13, lineHeight: 18 }} numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
        {children}
      </View>
    </View>
  );
}
