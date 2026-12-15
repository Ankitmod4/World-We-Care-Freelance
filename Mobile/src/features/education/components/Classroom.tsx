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
 *
 * A recorded class (part 9): the server answers 409 RECORDING_CONSENT until
 * the learner agrees; the panel asks (the parent agrees for a child) and
 * joins again with recordingConsent.
 */
import type { ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import { LivePill } from "@/features/live";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { openOnWeb, openWebPath } from "@/lib/utils/web-path";
import { useTheme } from "@/theme";
import { AppText, Button, Icon, SelectField, toast, type IconName } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { confirmAction } from "@/lib/utils/confirm";
import { needsRecordingConsent, useJoinClass } from "../api";

/** Someone in the family who can join: "self" or a child's id, and the name to show. */
export interface ClassLearner {
  key: string;
  name: string;
  /** A child joins through their parent, who agrees to a recording for them. */
  isChild?: boolean;
}

/** Joins a class, asking for recording consent first when the server says the class is recorded. */
export function useJoinWithConsent(courseId: string) {
  const t = useT();
  const join = useJoinClass(courseId);
  const run = (sessionId: string, title: string, learner?: ClassLearner, consent = false) => {
    join.mutate(
      { sessionId, learner: learner?.key, recordingConsent: consent || undefined },
      {
        onSuccess: openClassroom,
        onError: async (err) => {
          if (!consent && needsRecordingConsent(err)) {
            const ok = await confirmAction({
              title: t("mobile.edu.rec.consentTitle", "This class is recorded"),
              message: learner?.isChild
                ? t(
                    "mobile.edu.rec.consentChild",
                    "The teacher records “{title}”. As {name}'s parent or guardian, do you agree to them being recorded? The recording is shared only with the class.",
                    { title, name: learner.name },
                  )
                : t("mobile.edu.rec.consentSelf", "The teacher records “{title}”. Do you agree to being recorded? The recording is shared only with the class.", { title }),
              confirmText: t("mobile.edu.rec.agree", "I agree, join"),
            });
            if (ok) run(sessionId, title, learner, true);
            return;
          }
          toast(errorMessage(err), "error");
        },
      },
    );
  };
  return { join: run, isPending: join.isPending };
}

export interface ClassroomPanelProps {
  courseId: string;
  session: Pick<Ed.Session, "id" | "title" | "status" | "classroom">;
  /** The enrolled learners (empty for the teacher). With more than one, "Join class" asks who is joining. */
  learners?: readonly ClassLearner[];
  /** The course's teacher: may join any time to test the class. */
  isTeacher?: boolean;
  /** Leave the join button out: the teacher's manage screen puts it in its action bar (`useTeacherStart`). */
  hideJoin?: boolean;
}

/** Whether a class has a classroom to show: yours to see, not cancelled, and not long over. */
export function hasClassroom(s: Pick<Ed.Session, "status" | "classroom">): boolean {
  return !!s.classroom && s.status !== "CANCELLED" && (s.status !== "COMPLETED" || s.classroom.joinOpen);
}

/** Goes where the join answer says: the app's live screen or the meeting link. */
export function openClassroom(res: Ed.JoinResponse) {
  if (res.kind === "live") {
    const slug = res.url.match(/^\/live\/([^/?#]+)/)?.[1];
    // The teacher's own broadcast: its studio.
    if (slug && /\/broadcast$/.test(res.url)) router.push(`/live/studio/${slug}` as Href);
    else if (slug) router.push(`/live/${slug}` as Href);
    else openWebPath(res.url);
    return;
  }
  Linking.openURL(res.url).catch(() => openOnWeb(res.url));
}

export function ClassroomPanel({ courseId, session: s, learners = [], isTeacher = false, hideJoin = false }: ClassroomPanelProps) {
  const { spacing } = useTheme();
  const t = useT();
  const join = useJoinWithConsent(courseId);
  const start = useTeacherStart(courseId, s);
  const room = s.classroom;
  if (!room || !hasClassroom(s)) return null;

  const stream = room.liveStream;
  const hasWay = !!stream || !!room.meetingUrl;
  const canJoin = !hideJoin && hasWay && (room.joinOpen || isTeacher);
  const ask = !isTeacher && learners.length > 1;

  const go = (key?: string) => {
    if (join.isPending) return;
    join.join(s.id, s.title, key ? (learners.find((l) => l.key === key) ?? { key, name: "" }) : undefined);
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

      {isTeacher ? (
        // The teacher's own class: named for what it does, and nothing to press once the broadcast has ended.
        !hideJoin && start ? (
          <Button
            title={start.label}
            icon={start.icon}
            size="xs"
            loading={start.loading}
            onPress={start.onPress}
            accessibilityLabel={start.a11y}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null
      ) : canJoin ? (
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

      {hasWay && !room.joinOpen && (!isTeacher || start) ? (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {isTeacher
            ? t("mobile.edu.class.teacherOpenHint", "Students can join from 15 minutes before the start. You can open it now to test it.")
            : t("mobile.edu.class.joinFrom", "You can join from 15 minutes before the start")}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * The teacher's way into their own class, named for what it does:
 * Start class (their broadcast's studio, not yet live), Open studio
 * (live now) or Open meeting (the meeting link). Null when there's
 * nothing to open: no way set, or the broadcast has ended (its
 * recording is on the class page).
 */
export function useTeacherStart(courseId: string, s: Pick<Ed.Session, "id" | "title" | "status" | "classroom">) {
  const t = useT();
  const join = useJoinWithConsent(courseId);
  const room = s.classroom;
  if (!room || !hasClassroom(s)) return null;
  const stream = room.liveStream && room.liveStream.status !== "ENDED" ? room.liveStream : null;
  if (!stream && !room.meetingUrl) return null;
  const label = stream
    ? stream.status === "LIVE"
      ? t("mobile.edu.class.openStudio", "Open studio")
      : t("mobile.edu.class.startClass", "Start class")
    : t("mobile.edu.class.openMeeting", "Open meeting");
  return {
    icon: (stream ? "live-tv" : "videocam") as IconName,
    label,
    loading: join.isPending,
    onPress: () => { if (!join.isPending) join.join(s.id, s.title); },
    a11y: `${label}: ${s.title}`,
  };
}

export interface ClassBarAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  /** The gold cell: the one thing to do next. */
  primary?: boolean;
  loading?: boolean;
  a11y?: string;
  expanded?: boolean;
}

/**
 * A row of equal cells, an icon over a short label, across the full
 * width: Start class · Attendance · Class page. Pill buttons side by
 * side didn't fit a phone and stacked into a column; three cells of a
 * third each fit from 320 px up.
 */
export function ClassActionBar({ actions }: { actions: ClassBarAction[] }) {
  const { colors, spacing, scheme, gradients } = useTheme();
  const line = scheme === "dark" ? "rgba(255,255,255,0.10)" : colors.border;
  return (
    <View style={{ flexDirection: "row", borderRadius: 14, borderWidth: 1, borderColor: line, overflow: "hidden" }}>
      {actions.map((a, i) => (
        <Pressable
          key={a.key}
          onPress={a.onPress}
          disabled={a.loading}
          accessibilityRole="button"
          accessibilityLabel={a.a11y ?? a.label}
          accessibilityState={{ busy: !!a.loading, ...(a.expanded === undefined ? {} : { expanded: a.expanded }) }}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 60,
            alignItems: "center",
            justifyContent: "center",
            gap: 3,
            paddingVertical: spacing.sm,
            paddingHorizontal: spacing.xxs,
            borderLeftWidth: i ? 1 : 0,
            borderLeftColor: line,
            opacity: a.loading ? 0.6 : pressed ? 0.75 : 1,
            backgroundColor: !a.primary && pressed ? (scheme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)") : "transparent",
          })}
        >
          {a.primary ? <LinearGradient colors={gradients.gold} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
          <Icon name={a.icon} size={20} color={a.primary ? colors.onAccent : colors.text} />
          <AppText align="center" style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "600", color: a.primary ? colors.onAccent : colors.text }}>
            {a.label}
          </AppText>
        </Pressable>
      ))}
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
          // Wraps rather than cutting the broadcast's title short.
          <AppText tone="muted" style={{ flexShrink: 1, fontSize: 13, lineHeight: 18 }} numberOfLines={3}>
            {detail}
          </AppText>
        ) : null}
        {children}
      </View>
    </View>
  );
}
