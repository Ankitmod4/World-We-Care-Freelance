/**
 * The live classroom on the class screen (worldwecare.com/src/lib/classroom.ts):
 *   POST …/sessions/[sid]/presence  → ClassPresenceResponse (the heartbeat, every 20 s while the screen is focused)
 *   POST …/sessions/[sid]/hand { raised, learner? } (learners who joined, while the class is on)
 *   POST …/sessions/[sid]/participants { action, enrollmentId, reason? } (the teacher)
 *
 *  • useClassPresence: the heartbeat. Keeps the learner "in class now" (seen in
 *    the last minute) and brings back the count, raised hands, and whether the
 *    teacher muted or removed the viewer's learners;
 *  • LearnerClassBar: how many are in class, Raise / Lower hand for each learner
 *    who joined, and the teacher's mute or removal;
 *  • ParticipantsPanel (the teacher): everyone who joined, raised hands first and
 *    highlighted, then in class now, then who left, then removed; tap ⋯ to lower
 *    a hand, mute / unmute in the chat, remove from this class (optional reason,
 *    they're told) or let back in;
 *  • RemovedFromClass: what a removed learner sees instead of the class.
 */
import { View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { chooseAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, EmptyState, GroupHeading, Icon, IconButton, StatusPill, promptText, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useScreenFocused } from "../api";

const e = encodeURIComponent;
const base = (slugOrId: string, sid: string) => `/api/user/education/courses/${e(slugOrId)}/sessions/${e(sid)}`;
const REASON_MAX = 300;

export const liveClassApi = {
  presence: (slugOrId: string, sid: string) => api.post<Ed.ClassPresenceResponse>(`${base(slugOrId, sid)}/presence`),
  hand: (slugOrId: string, sid: string, b: Ed.ClassHandInput) => api.post<Ed.ClassPresenceResponse>(`${base(slugOrId, sid)}/hand`, b),
  participant: (slugOrId: string, sid: string, b: Ed.ClassParticipantInput) => api.post<Ed.ClassPresenceResponse>(`${base(slugOrId, sid)}/participants`, b),
};

const presenceKey = (slugOrId: string, sid: string) => ["education", "class-presence", slugOrId, sid] as const;

/** The heartbeat while the screen is focused; starts from the class's own presence. */
export function useClassPresence(slugOrId: string, sessionId: string, initial?: Ed.ClassPresenceResponse, enabled = true) {
  const focused = useScreenFocused();
  const every = (initial?.heartbeatSec ?? 20) * 1000;
  return useQuery({
    queryKey: presenceKey(slugOrId, sessionId),
    queryFn: () => liveClassApi.presence(slugOrId, sessionId),
    enabled: !!slugOrId && !!sessionId && enabled,
    placeholderData: initial,
    refetchInterval: focused ? every : false,
    refetchIntervalInBackground: false,
  });
}

function usePresenceAction<V>(slugOrId: string, sessionId: string, fn: (v: V) => Promise<Ed.ClassPresenceResponse>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => qc.setQueryData(presenceKey(slugOrId, sessionId), data),
    onError: (err) => toast(errorMessage(err), "error"),
  });
}

/** Learners: the count, Raise / Lower hand, and the teacher's mute or removal. */
export function LearnerClassBar({ presence, slugOrId, sessionId }: { presence: Ed.ClassPresenceResponse; slugOrId: string; sessionId: string }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const hand = usePresenceAction(slugOrId, sessionId, (b: Ed.ClassHandInput) => liveClassApi.hand(slugOrId, sessionId, b));
  const several = presence.mine.length > 1;
  const joined = presence.mine.filter((m) => m.joined && !m.removed);
  const muted = presence.mine.filter((m) => m.muted && !m.removed);
  const removed = presence.mine.filter((m) => m.removed);
  if (!presence.isOn && !muted.length && !removed.length) return null;
  const who = (m: Ed.ClassMine) => (m.isChild ? m.name : t("mobile.edu.live.you", "You"));

  return (
    <View style={[card, { padding: spacing.md, gap: spacing.sm }]}>
      {presence.isOn ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: statusColors.success }} />
          <AppText style={{ flex: 1, fontSize: 14, lineHeight: 19, fontWeight: "600" }}>
            {t.plural("mobile.edu.live.inClass", presence.inClass, { one: "{count} student in class now", other: "{count} students in class now" })}
          </AppText>
        </View>
      ) : null}

      {presence.isOn && joined.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {joined.map((m) => (
            <Button
              key={m.key}
              icon="emoji-people"
              size="sm"
              variant={m.handRaised ? "primary" : "secondary"}
              title={
                m.handRaised
                  ? several
                    ? t("mobile.edu.live.lowerFor", "Lower {name}'s hand", { name: who(m) })
                    : t("mobile.edu.live.lower", "Lower hand")
                  : several
                    ? t("mobile.edu.live.raiseFor", "Raise hand for {name}", { name: who(m) })
                    : t("mobile.edu.live.raise", "Raise hand")
              }
              loading={hand.isPending && hand.variables?.learner === m.key}
              disabled={hand.isPending}
              onPress={() => hand.mutate({ learner: m.key, raised: !m.handRaised })}
            />
          ))}
        </View>
      ) : null}
      {presence.isOn && joined.some((m) => m.handRaised) ? (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.live.handUp", "The teacher can see your raised hand.")}
        </AppText>
      ) : null}
      {presence.isOn && !joined.length && !removed.length ? (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.live.joinToRaise", "Join the class to raise your hand.")}
        </AppText>
      ) : null}

      {muted.map((m) => (
        <Notice key={`mute:${m.key}`} icon="volume-off" color={statusColors.warning}>
          {m.isChild
            ? t("mobile.edu.live.mutedChild", "The teacher has muted {name} in this class's chat.", { name: m.name })
            : t("mobile.edu.live.mutedSelf", "The teacher has muted you in this class's chat. You can still read it.")}
        </Notice>
      ))}
      {removed.map((m) => (
        <Notice key={`rm:${m.key}`} icon="person-remove" color={statusColors.danger}>
          {(m.isChild
            ? t("mobile.edu.live.removedChild", "The teacher removed {name} from this class.", { name: m.name })
            : t("mobile.edu.live.removedSelf", "The teacher removed you from this class.")) +
            (m.removedReason ? " " + t("mobile.edu.live.reason", "Reason: {reason}", { reason: m.removedReason }) : "")}
        </Notice>
      ))}
    </View>
  );
}

function Notice({ icon, color, children }: { icon: "volume-off" | "person-remove"; color: string; children: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
      <Icon name={icon} size={17} color={color} />
      <AppText style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>{children}</AppText>
    </View>
  );
}

/** A removed learner: instead of the class. */
export function RemovedFromClass({ presence, onOpenCourse }: { presence: Ed.ClassPresenceResponse; onOpenCourse: () => void }) {
  const t = useT();
  const only = presence.mine.length === 1 ? presence.mine[0] : null;
  const reason = presence.mine.find((m) => m.removedReason)?.removedReason ?? null;
  return (
    <EmptyState
      emoji="🚪"
      title={t("mobile.edu.live.removedTitle", "You've left this class")}
      message={
        (only?.isChild
          ? t("mobile.edu.live.removedBlurbChild", "The teacher removed {name} from this class, so they can't rejoin it. They're still enrolled in the course.", { name: only.name })
          : t("mobile.edu.live.removedBlurb", "The teacher removed you from this class, so you can't rejoin it. You're still enrolled in the course.")) +
        (reason ? " " + t("mobile.edu.live.reason", "Reason: {reason}", { reason }) : "")
      }
      actionLabel={t("mobile.edu.openCourse", "Open the course")}
      onAction={onOpenCourse}
    />
  );
}

type Group = "hand" | "in" | "left" | "removed";
const groupOf = (p: Ed.ClassParticipant): Group => (p.removed ? "removed" : p.handRaisedAt ? "hand" : p.inClass ? "in" : "left");

/** The teacher: who is in class, raised hands first, with the controls. */
export function ParticipantsPanel({
  presence,
  slugOrId,
  sessionId,
  enrolled,
  recorded,
}: {
  presence: Ed.ClassPresenceResponse;
  slugOrId: string;
  sessionId: string;
  enrolled: number;
  recorded: boolean;
}) {
  const { colors, spacing, radius, scheme, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const act = usePresenceAction(slugOrId, sessionId, (b: Ed.ClassParticipantInput) => liveClassApi.participant(slugOrId, sessionId, b));
  const list = presence.participants ?? [];
  const line = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;
  const heading: Record<Group, string> = {
    hand: t("mobile.edu.live.groupHands", "Raised hands"),
    in: t("mobile.edu.live.groupIn", "In class now"),
    left: t("mobile.edu.live.groupLeft", "Joined earlier, left"),
    removed: t("mobile.edu.live.groupRemoved", "Removed from this class"),
  };

  const tools = async (p: Ed.ClassParticipant) => {
    const choices: { value: Ed.ClassParticipantAction; label: string }[] = [];
    if (p.handRaisedAt) choices.push({ value: "lower", label: t("mobile.edu.live.lowerHand", "Lower hand") });
    if (!p.removed) choices.push(p.muted ? { value: "unmute", label: t("mobile.edu.live.unmute", "Unmute in chat") } : { value: "mute", label: t("mobile.edu.live.mute", "Mute in chat") });
    choices.push(p.removed ? { value: "readmit", label: t("mobile.edu.live.readmit", "Let back in") } : { value: "remove", label: t("mobile.edu.live.remove", "Remove from class") });
    const action = await chooseAction({ title: p.name, choices });
    if (!action) return;
    if (action === "remove") {
      const reason = await promptText({
        title: t("mobile.edu.live.removeTitle", "Remove {name} from this class?", { name: p.name }),
        message: t(
          "mobile.edu.live.removeIntro",
          "They leave the class screen, can't rejoin this class or post in its chat, and are told (a parent, for a child). They stay enrolled in the course. A reason is optional.",
        ),
        placeholder: t("mobile.edu.live.reasonPlaceholder", "Reason (optional, they read this)"),
        confirmText: t("mobile.edu.live.removeConfirm", "Remove"),
        destructive: true,
        multiline: true,
        maxLength: REASON_MAX,
      });
      if (reason === null) return;
      act.mutate(
        { action, enrollmentId: p.enrollmentId, ...(reason.trim() ? { reason: reason.trim() } : {}) },
        { onSuccess: () => toast(t("mobile.edu.live.removedDone", "{name} was removed from this class and told.", { name: p.name }), "success") },
      );
      return;
    }
    act.mutate(
      { action, enrollmentId: p.enrollmentId },
      action === "readmit" ? { onSuccess: () => toast(t("mobile.edu.live.readmitDone", "{name} can rejoin this class.", { name: p.name }), "success") } : undefined,
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.live.participants", "Students in this class")} />
      <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
        {t("mobile.edu.live.counts", "{in} in class now · {joined} of {total} joined", {
          in: t.number(presence.inClass),
          joined: t.number(list.length),
          total: t.number(enrolled),
        })}
      </AppText>
      {presence.handsRaised ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="emoji-people" size={18} color={gold} />
          <AppText style={{ flex: 1, fontSize: 14, lineHeight: 19, fontWeight: "700" }}>
            {t.plural("mobile.edu.live.hands", presence.handsRaised, { one: "{count} raised hand", other: "{count} raised hands" })}
          </AppText>
        </View>
      ) : null}
      {list.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2, paddingVertical: spacing.xs }]}>
          {list.map((p, i) => {
            const g = groupOf(p);
            const prev = list[i - 1];
            const next = list[i + 1];
            const first = !prev || groupOf(prev) !== g;
            const when = p.inClass || !p.lastSeenAt ? t("mobile.edu.live.joinedAgo", "Joined {ago}", { ago: timeAgo(p.joinedAt) }) : t("mobile.edu.live.lastSeen", "Last seen {ago}", { ago: timeAgo(p.lastSeenAt) });
            return (
              <View key={p.enrollmentId}>
                {first ? (
                  <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", paddingTop: spacing.sm + 2, paddingBottom: spacing.xs }}>
                    {heading[g]}
                  </AppText>
                ) : null}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                    paddingVertical: spacing.sm,
                    paddingHorizontal: g === "hand" ? spacing.sm : 0,
                    marginBottom: g === "hand" ? spacing.xs : 0,
                    borderRadius: g === "hand" ? radius.md : 0,
                    borderLeftWidth: g === "hand" ? 3 : 0,
                    borderLeftColor: gold,
                    backgroundColor: g === "hand" ? (scheme === "dark" ? "rgba(220,174,84,0.12)" : "rgba(220,174,84,0.14)") : "transparent",
                    borderBottomWidth: g !== "hand" && next && groupOf(next) === g ? 1 : 0,
                    borderBottomColor: line,
                    opacity: g === "removed" ? 0.75 : 1,
                  }}
                >
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.inClass ? statusColors.success : colors.border }} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                      {p.name}
                      {p.parentName ? (
                        <AppText tone="muted" style={{ fontSize: 12.5, fontWeight: "400" }}>
                          {"  " + t("mobile.edu.live.childOf", "{parent}'s child", { parent: p.parentName })}
                        </AppText>
                      ) : null}
                    </AppText>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs + 2 }}>
                      {p.handRaisedAt ? <StatusPill label={t("mobile.edu.live.handRaised", "Hand raised")} color={statusColors.gold} /> : null}
                      {p.muted && !p.removed ? <StatusPill label={t("mobile.edu.live.muted", "Muted")} color={statusColors.warning} /> : null}
                      {recorded && !p.recordingConsent ? <StatusPill label={t("mobile.edu.rec.notAgreed", "No consent")} color={statusColors.neutral} /> : null}
                      <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                        {when}
                      </AppText>
                    </View>
                    {p.removed && p.removedReason ? (
                      <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                        {t("mobile.edu.live.reason", "Reason: {reason}", { reason: p.removedReason })}
                      </AppText>
                    ) : null}
                  </View>
                  <IconButton
                    icon="more-horiz"
                    tone="plain"
                    disabled={act.isPending}
                    onPress={() => void tools(p)}
                    label={t("mobile.edu.live.toolsA11y", "Options for {name}", { name: p.name })}
                  />
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {t("mobile.edu.live.nobody", "Nobody has joined yet.")}
        </AppText>
      )}
    </View>
  );
}
