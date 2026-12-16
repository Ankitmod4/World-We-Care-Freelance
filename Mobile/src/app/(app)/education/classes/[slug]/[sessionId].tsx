/**
 * One class's page (Education part 9), for the teacher and enrolled learners:
 *   GET  /api/user/education/courses/[id]/sessions/[sid]/classroom → ClassroomResponse
 *   GET  …/messages (polled every 4 s while open) · POST …/messages { body, kind, learner }
 *   POST …/moderate { action, messageId? } (the teacher)
 *
 * Top to bottom: the class (when, "Recorded", live now), how to join with
 * "Join class" (asks for recording consent when the class is recorded),
 * the recordings once the teacher adds them, the class chat with questions
 * for the teacher, and (teacher only) who joined and whether they agreed to
 * the recording.
 *
 * Learners can post from 15 minutes before the class to 15 minutes after;
 * a parent posts for their child, shown as "Mia (Sam's child)". Questions
 * stand out until the teacher marks them answered. The teacher can close
 * the chat, hide a message, and mark questions answered (tap ⋯ on a message).
 *
 * The live classroom (components/LiveClassroom): POST …/presence every 20 s while
 * the screen is focused. Learners see how many are in class and raise a hand;
 * the teacher sees who is in class (raised hands first) and, with ⋯, lowers a
 * hand, mutes in the chat, removes from the class or lets back in. A removed
 * learner's screen closes into a notice on the next heartbeat.
 */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { CavalryNotice } from "@/features/cavalry";
import { ReportClassMessageButton } from "@/features/privacy";
import {
  AddToCalendarButton,
  ClassroomPanel,
  LearnerClassBar,
  ParticipantsPanel,
  RemovedFromClass,
  SessionRow,
  eduRoutes,
  openInBrowser,
  educationApi,
  useClassMessages,
  useClassroom,
  useModerateClass,
  usePostClassMessage,
  useClassPresence,
  type ClassLearner,
} from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { chooseAction, confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, GroupHeading, Icon, IconButton, IconTile, LoadingView, Page, SelectField, StatusPill, TextField, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const BODY_MAX = 1000;

export default function ClassScreen() {
  const { slug = "", sessionId = "" } = useLocalSearchParams<{ slug: string; sessionId: string }>();
  const t = useT();
  const q = useClassroom(slug, sessionId);
  const live = useClassPresence(slug, sessionId, q.data?.presence, !!q.data);
  const title = t("mobile.edu.classPage.title", "Class");
  const goBack = () => (router.canGoBack() ? router.back() : slug ? router.replace({ pathname: "/education/courses/[slug]", params: { slug } } as Href) : router.replace("/education" as Href));

  if (!q.data) {
    const status = isApiError(q.error) ? q.error.status : 0;
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {status === 404 || status === 403 ? (
          <EmptyState
            emoji="🔒"
            title={status === 403 ? t("mobile.edu.classPage.forbiddenTitle", "This class is for its students") : t("mobile.edu.classPage.missingTitle", "This class isn't here")}
            message={status === 403 ? errorMessage(q.error) : t("mobile.edu.classPage.missingMessage", "It may have been cancelled or removed.")}
            actionLabel={t("mobile.edu.openCourse", "Open the course")}
            onAction={() => eduRoutes.course(slug)}
          />
        ) : q.isPending ? (
          <LoadingView />
        ) : (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Page>
    );
  }

  const room = q.data;
  const presence = live.data ?? room.presence ?? null;
  const key = slug || room.course.id;
  // Removed from this class by the teacher: the class closes into a notice (no chat, no polling).
  if (room.role === "learner" && presence?.removed) {
    return (
      <Page area="library" title={title} subtitle={room.course.title} back onBack={goBack}>
        <RemovedFromClass presence={presence} onOpenCourse={() => eduRoutes.course(slug || room.course.slug)} />
      </Page>
    );
  }
  return (
    <Page area="library" title={title} subtitle={room.course.title} back onBack={goBack} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <ClassHeader room={room} />
      {presence && room.role === "learner" ? <LearnerClassBar presence={presence} slugOrId={key} sessionId={room.session.id} /> : null}
      <Recordings room={room} slug={slug} />
      <Chat room={room} slug={slug} presence={presence} />
      {room.attendance ? (
        presence?.participants ? (
          <ParticipantsPanel presence={presence} slugOrId={key} sessionId={room.session.id} enrolled={room.attendance.enrolled} recorded={room.session.recorded} />
        ) : (
          <Attendance attendance={room.attendance} recorded={room.session.recorded} />
        )
      ) : null}
    </Page>
  );
}

/** The class, how to join and the recording note. */
function ClassHeader({ room }: { room: Ed.ClassroomResponse }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const s = room.session;
  const teacher = room.role === "teacher";
  const learners: ClassLearner[] = room.learners.map((l) => ({ key: l.key, name: l.isChild ? l.name : t("mobile.edu.family.youName", "{name} (you)", { name: l.name }), isChild: l.isChild }));
  const session: Ed.Session = {
    id: s.id,
    title: s.title,
    description: s.description,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    durationMin: s.durationMin,
    status: s.status,
    cancelledReason: null,
    recorded: s.recorded,
    classroom: { liveStream: s.liveStream, meetingUrl: s.meetingUrl, joinOpen: s.isOn },
  };
  const joined = room.learners.filter((l) => l.joined);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
        <SessionRow
          session={session}
          footer={
            <View style={{ gap: spacing.sm }}>
              {s.isOn ? <StatusPill label={t("mobile.edu.classPage.onNow", "On now")} color={statusColors.success} /> : null}
              {s.status !== "CANCELLED" ? <ClassroomPanel courseId={room.course.id} session={session} learners={learners} isTeacher={teacher} /> : null}
              {s.status === "SCHEDULED" ? <AddToCalendarButton courseId={room.course.id} sessionId={s.id} /> : null}
              {joined.length ? (
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                  {t("mobile.edu.classPage.joinedAs", "Joined: {names}", { names: joined.map((l) => l.name).join(", ") })}
                </AppText>
              ) : null}
            </View>
          }
        />
      </View>
      {s.recorded ? (
        <CavalryNotice tone="neutral" icon="fiber-manual-record" title={t("mobile.edu.rec.noticeTitle", "This class is recorded")}>
          {teacher
            ? t("mobile.edu.rec.noticeTeacher", "Students agree to the recording when they join. Add the recording under Learning material afterwards, as the recording of this class.")
            : t("mobile.edu.rec.noticeLearner", "You'll be asked to agree when you join. The recording is shared only with this class.")}
        </CavalryNotice>
      ) : null}
    </View>
  );
}

/**
 * The class's recordings: the broadcast's own recording once the lesson has ended (signed links), and
 * any the teacher added (a link opens in the browser, a file through a five-minute link).
 */
function Recordings({ room, slug }: { room: Ed.ClassroomResponse; slug: string }) {
  const { colors, spacing, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const segments = room.broadcastRecording?.available ? room.broadcastRecording.segments : [];
  const rows: { id: string; title: string; open: () => Promise<void> }[] = [
    ...segments.map((seg, i) => ({
      id: `b:${seg.start}`,
      title:
        (segments.length > 1
          ? t("mobile.edu.rec.broadcastPart", "Lesson recording, part {n}", { n: i + 1 })
          : t("mobile.edu.rec.broadcast", "Lesson recording")) +
        " · " +
        t("mobile.edu.rec.minutes", "{n}\u00a0min", { n: Math.max(1, Math.round(seg.durationSec / 60)) }),
      open: () => openInBrowser(seg.url),
    })),
    ...room.recordings.map((r) => ({
      id: r.id,
      title: r.title,
      open: async () => {
        if (r.kind === "LINK" && r.url) await openInBrowser(r.url);
        else {
          const { url } = await educationApi.materialLink(slug || room.course.id, r.id);
          await openInBrowser(url);
        }
      },
    })),
  ];
  const unavailable = room.broadcastRecording && !room.broadcastRecording.available ? room.broadcastRecording.reason : null;
  if (!rows.length && !unavailable) return null;
  const open = async (r: (typeof rows)[number]) => {
    setBusy(r.id);
    try {
      await r.open();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.rec.heading", "Recordings")} count={rows.length} />
      {unavailable ? (
        <AppText style={{ fontSize: 14, lineHeight: 20, color: colors.textMuted }}>{unavailable}</AppText>
      ) : null}
      {rows.length ? (
      <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
        {rows.map((r, i) => (
          <View
            key={r.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              paddingVertical: spacing.md - 2,
              borderBottomWidth: i < rows.length - 1 ? 1 : 0,
              borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
            }}
          >
            <IconTile icon="smart-display" />
            <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" }} numberOfLines={2}>
              {r.title}
            </AppText>
            <Button
              title={t("mobile.edu.rec.watch", "Watch")}
              icon="play-arrow"
              size="xs"
              loading={busy === r.id}
              onPress={() => void open(r)}
              accessibilityLabel={t("mobile.edu.rec.watchA11y", "Watch {title}", { title: r.title })}
            />
          </View>
        ))}
      </View>
      ) : null}
    </View>
  );
}

/** The chat: questions stand out; the teacher's tools on each message; the composer. */
function Chat({ room, slug, presence }: { room: Ed.ClassroomResponse; slug: string; presence: Ed.ClassPresenceResponse | null }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const key = slug || room.course.id;
  const msgs = useClassMessages(key, room.session.id);
  const moderate = useModerateClass(key, room.session.id);
  const teacher = room.role === "teacher";
  const items = msgs.data?.items ?? [];
  const closed = msgs.data?.chatClosed ?? room.session.chatClosed;
  const [onlyQuestions, setOnlyQuestions] = useState(false);
  const open = items.filter((m) => m.kind === "QUESTION" && !m.answered && !m.hidden).length;
  const shown = onlyQuestions ? items.filter((m) => m.kind === "QUESTION") : items;

  const toggleChat = async () => {
    if (!closed) {
      const ok = await confirmAction({
        title: t("mobile.edu.chat.closeTitle", "Close the chat?"),
        message: t("mobile.edu.chat.closeMessage", "Students can read it but can't post until you open it again."),
        confirmText: t("mobile.edu.chat.close", "Close chat"),
      });
      if (!ok) return;
    }
    moderate.mutate({ action: closed ? "open" : "close" }, { onError: (err) => toast(errorMessage(err), "error") });
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
        <View style={{ flex: 1, minWidth: 140 }}>
          <GroupHeading label={t("mobile.edu.chat.heading", "Class chat")} count={items.length || undefined} />
        </View>
        {teacher ? (
          <Button
            title={closed ? t("mobile.edu.chat.open", "Open chat") : t("mobile.edu.chat.close", "Close chat")}
            icon={closed ? "lock-open" : "lock-outline"}
            variant="secondary"
            size="xs"
            loading={moderate.isPending && (moderate.variables?.action === "open" || moderate.variables?.action === "close")}
            onPress={() => void toggleChat()}
          />
        ) : null}
      </View>

      {items.some((m) => m.kind === "QUESTION") ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Chip label={t("mobile.edu.chat.all", "Everything")} active={!onlyQuestions} onPress={() => setOnlyQuestions(false)} />
          <Chip
            label={open ? t("mobile.edu.chat.questionsOpen", "Questions ({count} open)", { count: t.number(open) }) : t("mobile.edu.chat.questions", "Questions")}
            active={onlyQuestions}
            onPress={() => setOnlyQuestions(true)}
          />
        </View>
      ) : null}

      <View style={[card, { padding: spacing.md, gap: spacing.sm }]}>
        {msgs.isPending ? (
          <LoadingView />
        ) : msgs.isError && !msgs.data ? (
          <ErrorView error={msgs.error} onRetry={() => void msgs.refetch()} />
        ) : shown.length ? (
          shown.map((m) => <Message key={m.id} m={m} teacher={teacher} slug={key} sessionId={room.session.id} />)
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm }}>
            <Icon name="forum" size={20} color={colors.textMuted} />
            <AppText tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
              {onlyQuestions ? t("mobile.edu.chat.noQuestions", "No questions yet.") : t("mobile.edu.chat.empty", "No messages yet. Say hello or ask the teacher a question.")}
            </AppText>
          </View>
        )}
      </View>

      {closed ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="lock-outline" size={17} color={gold} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
            {teacher ? t("mobile.edu.chat.closedTeacher", "The chat is closed. Students can read it but not post.") : t("mobile.edu.chat.closed", "The teacher has closed the chat.")}
          </AppText>
        </View>
      ) : null}
      {room.session.status === "CANCELLED" ? null : <Composer room={room} slug={key} closed={closed} presence={presence} />}
    </View>
  );
}

function Message({ m, teacher, slug, sessionId }: { m: Ed.ClassMessage; teacher: boolean; slug: string; sessionId: string }) {
  const { colors, spacing, radius, scheme, gold } = useTheme();
  const t = useT();
  const moderate = useModerateClass(slug, sessionId);
  const question = m.kind === "QUESTION";

  const tools = async () => {
    const choices: { value: Ed.ModerateClassInput["action"]; label: string }[] = [];
    if (question) choices.push(m.answered ? { value: "unanswered", label: t("mobile.edu.chat.markOpen", "Mark not answered") } : { value: "answered", label: t("mobile.edu.chat.markAnswered", "Mark answered") });
    choices.push(m.hidden ? { value: "show", label: t("mobile.edu.chat.show", "Show again") } : { value: "hide", label: t("mobile.edu.chat.hide", "Hide message") });
    const action = await chooseAction({ title: m.authorName, message: m.body.slice(0, 140), choices });
    if (!action) return;
    moderate.mutate({ action, messageId: m.id }, { onError: (err) => toast(errorMessage(err), "error") });
  };

  const tint = question && !m.answered ? gold : null;
  return (
    <View
      style={{
        gap: 3,
        padding: spacing.sm + 2,
        borderRadius: radius.md,
        opacity: m.hidden ? 0.55 : 1,
        backgroundColor: m.isTeacher ? (scheme === "dark" ? "rgba(255,255,255,0.06)" : colors.surfaceAlt) : "transparent",
        borderLeftWidth: tint ? 3 : 0,
        borderLeftColor: tint ?? "transparent",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: 2 }}>
          <AppText style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "700", flexShrink: 1 }} numberOfLines={1}>
            {m.authorName}
            {m.mine ? " · " + t("mobile.edu.you", "you") : ""}
          </AppText>
          {m.isTeacher ? <StatusPill label={t("mobile.edu.chat.teacher", "Teacher")} color={statusColors.gold} /> : null}
          {question ? (
            <StatusPill
              label={m.answered ? t("mobile.edu.chat.answered", "Answered") : t("mobile.edu.chat.question", "Question")}
              color={m.answered ? statusColors.success : statusColors.warning}
            />
          ) : null}
          {m.hidden ? <StatusPill label={t("mobile.edu.chat.hidden", "Hidden")} color={statusColors.neutral} /> : null}
        </View>
        <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16 }}>
          {timeAgo(m.createdAt)}
        </AppText>
        {!m.mine && !m.hidden ? <ReportClassMessageButton id={m.id} author={m.authorName} /> : null}
        {teacher ? (
          <IconButton
            icon="more-horiz"
            tone="plain"
            disabled={moderate.isPending}
            onPress={() => void tools()}
            label={t("mobile.edu.chat.toolsA11y", "Options for {name}'s message", { name: m.authorName })}
          />
        ) : null}
      </View>
      <AppText selectable style={{ fontSize: 14.5, lineHeight: 20 }}>
        {m.body}
      </AppText>
    </View>
  );
}

/** Write a message; learners can mark it a question and, with children, say who it's for. */
function Composer({ room, slug, closed, presence }: { room: Ed.ClassroomResponse; slug: string; closed: boolean; presence: Ed.ClassPresenceResponse | null }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const post = usePostClassMessage(slug, room.session.id);
  const teacher = room.role === "teacher";
  const [body, setBody] = useState("");
  const [question, setQuestion] = useState(false);
  const [learner, setLearner] = useState(room.learners[0]?.key ?? "");
  // The teacher muted or removed the learner speaking now (the heartbeat says so).
  const mine = teacher ? null : (presence?.mine.find((m) => m.key === (learner || room.learners[0]?.key)) ?? null);
  const blocked = !!mine && (mine.muted || mine.removed);
  const otherKey = blocked ? presence?.mine.find((m) => !m.muted && !m.removed)?.key : undefined;
  // A parent whose child was muted speaks for someone who still can.
  useEffect(() => {
    if (otherKey) setLearner(otherKey);
  }, [otherKey]);
  const canPost = teacher ? true : room.canPost && !closed && !blocked;

  if (!canPost && blocked && mine && !closed) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name={mine.removed ? "person-remove" : "volume-off"} size={17} color={statusColors.warning} />
        <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
          {mine.removed
            ? t("mobile.edu.live.cantPostRemoved", "The teacher removed {name} from this class, so the chat is closed for them.", { name: mine.isChild ? mine.name : t("mobile.edu.live.you", "You") })
            : mine.isChild
              ? t("mobile.edu.live.mutedChild", "The teacher has muted {name} in this class's chat.", { name: mine.name })
              : t("mobile.edu.live.mutedSelf", "The teacher has muted you in this class's chat. You can still read it.")}
        </AppText>
      </View>
    );
  }

  if (!canPost) {
    if (closed) return null;
    const opens = new Date(room.session.opensAt).getTime() > Date.now();
    return (
      <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
        {opens
          ? t("mobile.edu.chat.opensLater", "You can post from 15 minutes before the class starts.")
          : t("mobile.edu.chat.ended", "The chat closed 15 minutes after the class ended. You can still read it.")}
      </AppText>
    );
  }

  const send = () => {
    const text = body.trim();
    if (!text || post.isPending) return;
    post.mutate(
      { body: text, ...(question && !teacher ? { kind: "QUESTION" as const } : {}), ...(!teacher && learner ? { learner } : {}) },
      {
        onSuccess: () => {
          setBody("");
          setQuestion(false);
        },
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  return (
    <View style={[card, { padding: spacing.md, gap: spacing.sm }]}>
      {!teacher && room.learners.length > 1 ? (
        <SelectField
          label={t("mobile.edu.chat.postingAs", "Posting for")}
          value={learner}
          options={room.learners.map((l) => ({ value: l.key, label: l.isChild ? l.name : t("mobile.edu.family.youName", "{name} (you)", { name: l.name }) }))}
          onChange={setLearner}
        />
      ) : null}
      <TextField
        label={question ? t("mobile.edu.chat.questionLabel", "Your question for the teacher") : t("mobile.edu.chat.messageLabel", "Message")}
        value={body}
        onChangeText={(v) => setBody(v.slice(0, BODY_MAX))}
        multiline
        maxLength={BODY_MAX}
        placeholder={teacher ? t("mobile.edu.chat.teacherPlaceholder", "Write to the class") : t("mobile.edu.chat.placeholder", "Write to the class")}
        hint={body.length > BODY_MAX * 0.8 ? t("mobile.edu.chat.counter", "{count} of {max} characters", { count: t.number(body.length), max: t.number(BODY_MAX) }) : undefined}
        style={{ minHeight: 60 }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
        {!teacher ? (
          <Chip
            label={t("mobile.edu.chat.askQuestion", "Ask as a question")}
            active={question}
            onPress={() => setQuestion((x) => !x)}
            accessibilityLabel={t("mobile.edu.chat.askQuestionA11y", "Mark this as a question for the teacher")}
          />
        ) : null}
        <View style={{ flex: 1 }} />
        <Button title={t("mobile.edu.chat.send", "Send")} icon="send" size="sm" loading={post.isPending} disabled={!body.trim()} onPress={send} />
      </View>
    </View>
  );
}

/** Teacher: who joined out of how many are enrolled, and recording consent. */
function Attendance({ attendance, recorded }: { attendance: NonNullable<Ed.ClassroomResponse["attendance"]>; recorded: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.classPage.attendance", "Who joined")} />
      <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
        {t("mobile.edu.classPage.joinedOf", "{joined} of {enrolled} students joined", { joined: t.number(attendance.joined.length), enrolled: t.number(attendance.enrolled) })}
      </AppText>
      {attendance.joined.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          {attendance.joined.map((a, i) => (
            <View
              key={a.enrollmentId}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                paddingVertical: spacing.sm + 2,
                borderBottomWidth: i < attendance.joined.length - 1 ? 1 : 0,
                borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                  {a.name}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                  {t("mobile.edu.classPage.joinedAgo", "Joined {ago}", { ago: timeAgo(a.joinedAt) })}
                </AppText>
              </View>
              {recorded ? (
                <StatusPill
                  label={a.recordingConsent ? t("mobile.edu.rec.agreed", "Agreed to recording") : t("mobile.edu.rec.notAgreed", "No consent")}
                  color={a.recordingConsent ? statusColors.success : statusColors.warning}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
