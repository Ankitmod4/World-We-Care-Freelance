/**
 * A chat room.
 *  GET  /api/user/chatrooms/[slug]                 room + permissions (canRead / canPost / isModerator / banned)
 *  POST …/join                                     join CTA (locked rooms, guest banner in PUBLIC rooms);
 *                                                  CRISIS → "Request sent" until a moderator approves;
 *                                                  CAVALRY without verification (joinNeedsVerification) → "Get verified"
 *  POST …/leave                                    cancel a pending join request
 *  GET  …/messages?limit / ?before / ?after        timeline (newest page, scroll-back, native polling)
 *  GET  …/stream?after                             SSE on web (messages / updated / deleted)
 *  GET  …/messages/sync?ids                        native: edits, reactions, pins, removals for loaded messages
 *  POST …/messages                                 optimistic send (sending → server row / failed + Retry)
 *  PATCH …/messages/[id]                           edit · report · moderator pin / unpin / remove / approve
 *  DELETE …/messages/[id]                          delete own
 *  POST …/messages/[id]/react                      optimistic reactions
 *  POST …/panic                                    "I need help now" (support & crisis rooms)
 *  POST …/read                                     after loads, new messages, sends and on focus (debounced)
 *  Room menu (⋯): rules, who's here, crisis help (every tier), leave room / cancel request.
 *  Message menu also offers Copy and Block author (POST /api/user/block; hidden for anonymous posts).
 */
import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Composer,
  CrisisHelpSheet,
  MessageActionSheet,
  MessageBubble,
  PinnedBar,
  RoomEmoji,
  RoomRulesSheet,
  buildTimelineRows,
  displayName,
  isCalmTier,
  memberCount,
  roomColor,
  roomRules,
  roomTitle,
  useChatMembers,
  useChatRoom,
  useJoinRoom,
  useLeaveRoom,
  usePanic,
  useRoomTimeline,
  useTierStyles,
  type MessageAction,
  type SendInput,
  type TimelineMessage,
  type TimelineRow,
} from "@/features/chat";
import { useSession } from "@/features/auth";
import { openVerification } from "@/features/cavalry";
import { ActionSheet, type SheetAction } from "@/features/feed/components/ActionSheet";
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import { TranslateToggle, useTranslatedFields, useTranslateTarget, utilsApi } from "@/features/feed";
import { copyLabel, copyText } from "@/features/messages";
import { useBlock } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, Icon, IconButton, LoadingMore, PageHeader, promptText, SkeletonRow, StatusPill, toast, useCardLook, usePageGutter } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

const ROOM_FIELDS = ["description"] as const;
/** Someone who wrote within this window counts as active now. */
const ACTIVE_MS = 15 * 60_000;

export default function ChatRoomScreen() {
  const { slug: raw } = useLocalSearchParams<{ slug: string }>();
  const slug = typeof raw === "string" ? raw : "";
  const t = useT();
  const gutter = usePageGutter();
  const room = useChatRoom(slug);

  if (room.data) return <Room room={room.data} />;
  return (
    <View style={{ flex: 1, backgroundColor: "transparent" }}>
      <PageHeader area="chat" title={t("mobile.chat.roomFallbackTitle", "Chat room")} />
      {room.isError ? (
        <ErrorView error={room.error} onRetry={() => void room.refetch()} />
      ) : (
        <View style={{ paddingHorizontal: gutter, paddingTop: 16, gap: 8 }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      )}
    </View>
  );
}

const OPENERS: Record<"calm" | "open", readonly Msg[]> = {
  calm: [
    msg("mobile.chat.openerCalmNew", "Hi, I'm new here"),
    msg("mobile.chat.openerCalmRoughDay", "Rough day today — just wanted to say hi"),
    msg("mobile.chat.openerCalmHolding", "How is everyone holding up?"),
  ],
  open: [
    msg("mobile.chat.openerGoodMorning", "Good morning, everyone!"),
    msg("mobile.chat.openerGoodThing", "What's one good thing from your day?"),
    msg("mobile.chat.openerHappy", "Hi! Happy to be here"),
  ],
};

function Room({ room }: { room: M.ChatRoomDetail }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const gutter = usePageGutter();
  const tiers = useTierStyles();
  const tier = tiers[room.tier];
  const calm = isCalmTier(room.tier);
  const me = useSession((s) => s.user);
  const slug = room.slug;

  const tl = useRoomTimeline(slug, { canRead: room.canRead, isMember: room.isMember, autoJoins: room.tier === "PUBLIC" && !room.isMember });
  const members = useChatMembers(slug, room.canRead);
  const join = useJoinRoom(slug);
  const cancelRequest = useLeaveRoom(slug);
  const leave = useLeaveRoom(slug);
  const panic = usePanic(slug);
  const block = useBlock();

  const [target, setTarget] = useState<TimelineMessage | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<M.ChatMessage | null>(null);
  const [fill, setFill] = useState<{ text: string; n: number } | null>(null);
  const [help, setHelp] = useState<{ open: boolean; result: M.ChatPanicResponse | null; error: string | null }>({ open: false, result: null, error: null });
  const [menuOpen, setMenuOpen] = useState(false);
  // Messages the reader asked to see in their language: id → translation, and which are showing.
  const lang = useTranslateTarget();
  const roomTr = useTranslatedFields("room", room.id, ROOM_FIELDS);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [showingTranslation, setShowingTranslation] = useState<Record<string, boolean>>({});
  const translateMessage = async (id: string) => {
    if (translations[id]) return setShowingTranslation((x) => ({ ...x, [id]: true }));
    if (!lang.target) return;
    try {
      const r = await utilsApi.translate([{ kind: "chatMessage", id, field: "body" }], lang.target);
      const text = r.values[`chatMessage:${id}:body`];
      if (!text) return toast(t("mobile.feed.noTranslation", "No translation available for this yet."), "info");
      setTranslations((x) => ({ ...x, [id]: text }));
      setShowingTranslation((x) => ({ ...x, [id]: true }));
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };
  const [rulesOpen, setRulesOpen] = useState(false);
  // Authors blocked from this screen: hidden at once (the server drops them on the next load / poll).
  const [blockedNow, setBlockedNow] = useState<ReadonlySet<string>>(() => new Set());

  const visible = useMemo(
    () => (blockedNow.size ? tl.messages.filter((m) => m.isOwn || !m.authorId || !blockedNow.has(m.authorId)) : tl.messages),
    [tl.messages, blockedNow],
  );
  const rows = useMemo(() => buildTimelineRows(visible, t), [visible, t]);
  const listRef = useRef<FlatList<TimelineRow>>(null);
  const send = useCallback(
    (input: SendInput) => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
      return tl.send(input);
    },
    [tl.send],
  );
  const canReact = room.canRead && !room.banned;
  const showComposer = room.canRead && room.canPost;
  // The designs put "I need help now" in every room; it asks before alerting anyone.
  const showHelp = room.canRead || calm;

  /* ── panic ── */
  const firePanic = useCallback(() => {
    setHelp({ open: true, result: null, error: null });
    panic.mutate(undefined, {
      onSuccess: (r) => setHelp({ open: true, result: r, error: null }),
      onError: (e) => setHelp({ open: true, result: null, error: errorMessage(e) }),
    });
  }, [panic]);

  const askForHelp = async () => {
    // Already alerted on this visit: just show the help again (the server would not page anyone twice inside 10 minutes anyway).
    if (help.result) return setHelp((h) => ({ ...h, open: true }));
    const ok = await confirmAction({
      title: t("mobile.chat.panicConfirmTitle", "Ask for help now?"),
      message: t("mobile.chat.panicConfirmMessage", "We'll quietly alert this room's moderators and show you crisis lines you can call or text right away."),
      confirmText: t("mobile.chat.getHelp", "Get help"),
      cancelText: t("mobile.chat.notNow", "Not now"),
    });
    if (ok) firePanic();
  };

  /* ── block an author ── */
  const blockAuthor = async (authorId: string, name: string) => {
    const ok = await confirmAction({
      title: t("mobile.chat.blockConfirmTitle", "Block {name}?", { name }),
      message: t("mobile.chat.blockConfirmMessage", "You won't see their messages in chat rooms or anywhere else, and they can't message you. You can unblock them in Settings."),
      confirmText: t("mobile.chat.block", "Block"),
      destructive: true,
    });
    if (!ok) return;
    block.mutate(
      { userId: authorId, block: true },
      {
        onSuccess: () => {
          setBlockedNow((prev) => new Set(prev).add(authorId));
          toast(t("mobile.chat.blockedToast", "{name} is blocked.", { name }), "success");
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );
  };

  /* ── room menu ── */
  const leaveRoom = async () => {
    const ok = await confirmAction({
      title: t("mobile.chat.leaveConfirmTitle", "Leave {name}?", { name: room.name }),
      message:
        room.tier === "PUBLIC"
          ? t("mobile.chat.leaveConfirmPublic", "It leaves “Your rooms” and you stop getting unread counts. You can rejoin any time.")
          : t("mobile.chat.leaveConfirmPrivate", "You won't be able to read this room until you join again."),
      confirmText: t("mobile.chat.leave", "Leave"),
      cancelText: t("mobile.chat.stay", "Stay"),
      destructive: true,
    });
    if (!ok) return;
    leave.mutate(undefined, {
      onSuccess: () => {
        toast(t("mobile.chat.leftRoom", "You left {name}.", { name: room.name }), "success");
        if (router.canGoBack()) router.back();
        else router.replace("/chatrooms");
      },
    });
  };

  const menuActions: SheetAction[] = [
    { label: t("mobile.chat.menuRules", "Room rules & info"), icon: "info-outline", onPress: () => setRulesOpen(true) },
    { label: t("mobile.chat.menuWhosHere", "Who's here"), hint: memberCount(t, room.memberCount), icon: "groups", onPress: () => router.push({ pathname: "/chatrooms/[slug]/members", params: { slug } }) },
    { label: t("mobile.chat.menuCrisisHelp", "Crisis help"), hint: t("mobile.chat.needHelpNowHint", "Alerts the room's moderators and shows crisis lines"), icon: "support-agent", onPress: () => void askForHelp() },
    // A group's chat follows group membership: leave the group, not the room.
    ...(room.group
      ? [{ label: t("mobile.chat.openGroup", "Open {name}", { name: room.group.name }), icon: "groups" as const, onPress: () => router.push(`/groups/${room.group!.slug}`) }]
      : room.isMember
      ? [{ label: t("mobile.chat.leaveRoom", "Leave room"), icon: "logout" as const, destructive: true, onPress: () => void leaveRoom() }]
      : room.requestPending
        ? [{ label: t("mobile.chat.cancelRequest", "Cancel request"), icon: "close" as const, destructive: true, onPress: () => cancelRequest.mutate() }]
        : []),
  ];

  /* ── message actions ── */
  const actionsFor = (m: TimelineMessage): MessageAction[] => {
    if (m.local) {
      return m.local.status === "failed"
        ? [
            { key: "retry", label: t("mobile.chat.trySendingAgain", "Try sending again"), icon: "refresh", onPress: () => tl.retry(m.id) },
            { key: "discard", label: t("mobile.chat.discard", "Discard"), icon: "delete-outline", destructive: true, onPress: () => tl.discard(m.id) },
          ]
        : [];
    }
    const list: MessageAction[] = [];
    if (showComposer) list.push({ key: "reply", label: t("mobile.chat.reply", "Reply"), icon: "reply", onPress: () => setReplyTo(m) });
    if (m.body) {
      const body = m.body;
      list.push({
        key: "copy",
        label: t.msg(copyLabel),
        icon: "content-copy",
        onPress: () =>
          void copyText(body).then((r) => {
            if (r === "copied") toast(t("mobile.chat.copied", "Copied to clipboard."), "success");
            else if (r === "failed") toast(t("mobile.chat.copyFailed", "Couldn't copy that message."), "error");
          }),
      });
    }
    if (m.body && !m.isOwn && lang.available) {
      list.push(
        showingTranslation[m.id]
          ? { key: "original", label: t("mobile.chat.showOriginal", "Show original"), icon: "translate", onPress: () => setShowingTranslation((x) => ({ ...x, [m.id]: false })) }
          : { key: "translate", label: t("mobile.feed.translateTo", "Translate to {language}", { language: lang.localeName }), icon: "translate", onPress: () => void translateMessage(m.id) },
      );
    }
    if (!m.isOwn && !m.isAnonymous && m.authorId) {
      const id = m.authorId;
      list.push({ key: "profile", label: t("mobile.chat.viewProfile", "View {name}'s profile", { name: m.authorName }), icon: "person-outline", onPress: () => router.push({ pathname: "/u/[id]", params: { id } }) });
    }
    if (m.isOwn) {
      list.push({
        key: "edit",
        label: t("mobile.chat.edit", "Edit"),
        icon: "edit",
        onPress: () =>
          void promptText({ title: t("mobile.chat.editMessageTitle", "Edit message"), initial: m.body, required: true, multiline: true, confirmText: t("mobile.chat.save", "Save") }).then((text) => {
            if (text !== null && text.trim() !== m.body) void tl.edit(m.id, text);
          }),
      });
      list.push({
        key: "delete",
        label: t("mobile.chat.delete", "Delete"),
        hint: t("mobile.chat.deleteHint", "Removes it for everyone"),
        icon: "delete-outline",
        destructive: true,
        onPress: () =>
          void confirmAction({
            title: t("mobile.chat.deleteConfirmTitle", "Delete this message?"),
            message: t("mobile.chat.deleteConfirmMessage", "It's removed for everyone, along with its reactions. This can't be undone."),
            confirmText: t("mobile.chat.delete", "Delete"),
            destructive: true,
          }).then(
            (ok) => ok && void tl.deleteOwn(m.id),
          ),
      });
    } else {
      list.push({ key: "report", label: t("mobile.chat.report", "Report"), hint: t("mobile.chat.reportHint", "Privately flag it for the team"), icon: "flag", destructive: true, onPress: () => setReportId(m.id) });
      // Never offered on anonymous posts: blocking would reveal who wrote it.
      if (!m.isAnonymous && m.authorId) {
        const authorId = m.authorId;
        const name = m.authorName;
        list.push({
          key: "block",
          label: t("mobile.chat.blockAuthor", "Block {name}", { name }),
          hint: t("mobile.chat.blockAuthorHint", "Hide their messages everywhere; they can't message you"),
          icon: "block",
          destructive: true,
          onPress: () => void blockAuthor(authorId, name),
        });
      }
    }
    if (room.isModerator) {
      list.push({ key: "pin", label: m.isPinned ? t("mobile.chat.unpin", "Unpin") : t("mobile.chat.pinToTop", "Pin to the top"), icon: "push-pin", moderator: true, onPress: () => void tl.moderate(m.id, m.isPinned ? "unpin" : "pin") });
      if (m.pending) list.push({ key: "approve", label: t("mobile.chat.approve", "Approve"), icon: "check-circle-outline", moderator: true, onPress: () => void tl.moderate(m.id, "approve") });
      list.push({
        key: "remove",
        label: t("mobile.chat.removeFromRoom", "Remove from room"),
        hint: t("mobile.chat.removeHint", "Hidden for everyone; kept for admin review"),
        icon: "remove-circle-outline",
        destructive: true,
        moderator: true,
        onPress: () =>
          void confirmAction({
            title: t("mobile.chat.removeConfirmTitle", "Remove this message?"),
            message: t("mobile.chat.removeConfirmMessage", "It's hidden from the room and kept for the admin team to review."),
            confirmText: t("mobile.chat.remove", "Remove"),
            destructive: true,
          }).then(
            (ok) => ok && void tl.moderate(m.id, "remove"),
          ),
      });
    }
    return list;
  };

  const renderRow = ({ item }: { item: TimelineRow }) =>
    item.kind === "day" ? (
      <View style={{ alignItems: "center", marginTop: spacing.md, marginBottom: spacing.xxs }} accessibilityRole="header">
        <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18 }}>
          {item.label}
        </AppText>
      </View>
    ) : (
      <MessageBubble
        m={item.m}
        first={item.first}
        last={item.last}
        calm={calm}
        canReact={canReact}
        onLongPress={setTarget}
        onReact={(id, emoji) => void tl.react(id, emoji)}
        onRetry={tl.retry}
        onDiscard={tl.discard}
        translation={showingTranslation[item.m.id] && translations[item.m.id] ? { text: translations[item.m.id]!, label: t("mobile.chat.translatedTo", "Translated to {language}", { language: lang.localeName }) } : null}
      />
    );

  const tint = roomColor(room.color, tier.color);
  // "Active now": people who wrote in the last 15 minutes, plus you (you're here).
  const activeNow = useMemo(() => {
    const since = Date.now() - ACTIVE_MS;
    const ids = new Set<string>();
    for (const m of tl.messages) if (!m.isOwn && m.authorId && new Date(m.createdAt).getTime() >= since) ids.add(m.authorId);
    return ids.size + 1;
  }, [tl.messages]);
  const loaded = !!tl.query.data;

  /* ── body ── */
  let body: React.ReactNode;
  if (!room.canRead) {
    const rules = roomRules(room.rulesText);
    body = (
      <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: spacing.xxl, gap: spacing.lg }}>
        <View style={{ alignItems: "center", gap: spacing.sm, paddingTop: spacing.md }}>
          <RoomEmoji emoji={room.emoji} color={tint} size={72} />
          {room.description ? (
            <>
              <AppText align="center" tone="muted">
                {roomTr.pick("description", room.description)}
              </AppText>
              <View style={{ alignSelf: "center" }}>
                <TranslateToggle tr={roomTr} color={gold} />
              </View>
            </>
          ) : null}
        </View>
        {rules.length ? (
          <View style={[card, { padding: spacing.lg, gap: spacing.sm }]}>
            <AppText variant="micro" style={{ color: gold, textTransform: "uppercase" }}>
              {t("mobile.chat.roomRules", "Room rules")}
            </AppText>
            {rules.map((r) => (
              <View key={r} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                <Icon name="check-circle" size={18} color={gold} />
                <AppText style={{ flex: 1 }}>{r}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        {room.banned ? (
          <Notice icon="block" text={t("mobile.chat.bannedNotice", "You can't post in this room. If you think this is a mistake, contact the World We Care team.")} />
        ) : room.status === "ARCHIVED" ? (
          <Notice icon="inventory-2" text={t("mobile.chat.archivedNoJoin", "This room is archived, so it can't take new members.")} />
        ) : room.requestPending ? (
          <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
            <Notice
              icon="hourglass-empty"
              text={t("mobile.chat.requestPendingNotice", "Request sent — pending. A moderator reviews every request to keep this room safe. We'll notify you when you're in.")}
            />
            <Button
              title={t("mobile.chat.cancelRequest", "Cancel request")}
              variant="secondary"
              loading={cancelRequest.isPending}
              accessibilityLabel={t("mobile.chat.cancelRequestA11y", "Cancel your request to join this room")}
              onPress={() =>
                void confirmAction({
                  title: t("mobile.chat.cancelRequestConfirmTitle", "Cancel your request?"),
                  message: t("mobile.chat.cancelRequestConfirmMessage", "You can ask to join again any time."),
                  confirmText: t("mobile.chat.cancelRequest", "Cancel request"),
                  cancelText: t("mobile.chat.keepIt", "Keep it"),
                }).then(
                  (ok) => ok && cancelRequest.mutate(),
                )
              }
            />
          </View>
        ) : room.group ? (
          <View style={{ gap: spacing.sm }}>
            <AppText align="center" variant="caption" tone="muted">
              {t("mobile.chat.groupJoinHint", "This is {name}'s chat. Join the group to read and post.", { name: room.group.name })}
            </AppText>
            <Button title={t("mobile.chat.openGroupToJoin", "Go to the group")} icon="groups" onPress={() => router.push(`/groups/${room.group!.slug}`)} />
          </View>
        ) : room.joinNeedsVerification ? (
          <View style={{ gap: spacing.sm }}>
            <Notice
              icon="verified-user"
              text={t("mobile.cavalry.roomNeedsVerification", "This room is for verified first responders and rescue organisations. Get verified to join.")}
            />
            <Button title={t("mobile.cavalry.getVerified", "Get verified")} icon="verified-user" onPress={openVerification} />
          </View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <AppText align="center" variant="caption" tone="muted">
              {room.joinNeedsApproval
                ? t("mobile.chat.joinApprovalHint", "A moderator approves each new member, so it stays a safe space.")
                : calm
                  ? t("mobile.chat.joinCalmHint", "Members only, so it stays a safe space. Joining is instant.")
                  : t("mobile.chat.joinOpenHint", "Join to read and post. It's instant.")}
            </AppText>
            <Button
              title={room.joinNeedsApproval ? t("mobile.chat.requestToJoin", "Request to join") : t("mobile.chat.joinRoom", "Join room")}
              loadingTitle={room.joinNeedsApproval ? t("mobile.chat.sending", "Sending…") : t("mobile.chat.joining", "Joining…")}
              loading={join.isPending}
              onPress={() => join.mutate()}
            />
          </View>
        )}
      </ScrollView>
    );
  } else if (tl.query.isError && !loaded) {
    body = <ErrorView error={tl.query.error} onRetry={() => void tl.query.refetch()} />;
  } else if (!loaded) {
    body = (
      <View style={{ paddingHorizontal: gutter, paddingTop: spacing.md, gap: spacing.sm }}>
        <SkeletonRow />
        <SkeletonRow />
        <SkeletonRow />
      </View>
    );
  } else if (!rows.length) {
    body = (
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end", paddingHorizontal: gutter, paddingBottom: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <EmptyState
          emoji="👋"
          title={t("mobile.chat.sayHello", "Say hello")}
          message={showComposer ? t("mobile.chat.quietHint", "It's quiet in here. Start the conversation — pick an opener or write your own.") : t("mobile.chat.noMessages", "No messages yet.")}
        >
          {showComposer ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm, marginTop: spacing.xs }}>
              {OPENERS[calm ? "calm" : "open"].map((o) => {
                const text = t.msg(o);
                return <Chip key={o.key} label={text} onPress={() => setFill((f) => ({ text, n: (f?.n ?? 0) + 1 }))} />;
              })}
            </View>
          ) : null}
        </EmptyState>
      </ScrollView>
    );
  } else {
    body = (
      <FlatList
        ref={listRef}
        inverted
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={renderRow}
        extraData={showingTranslation}
        onEndReached={tl.loadOlder}
        onEndReachedThreshold={0.4}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: spacing.md }}
        ListFooterComponent={
          tl.loadingOlder ? (
            <LoadingMore />
          ) : !tl.hasOlder ? (
            <AppText variant="caption" tone="subtle" align="center" style={{ marginVertical: spacing.lg }}>
              {t("mobile.chat.startOfRoom", "The start of {room}", { room: roomTitle(room) })}
            </AppText>
          ) : undefined
        }
      />
    );
  }

  /* ── footer ── */
  let footer: React.ReactNode = null;
  if (room.canRead) {
    if (showComposer) {
      footer = (
        <>
          {room.postNeedsApproval ? (
            <View style={{ paddingHorizontal: gutter, paddingTop: spacing.sm }}>
              <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
                {t("mobile.chat.firstMessageReviewed", "Your first message here is reviewed by a moderator before others can see it.")}
              </AppText>
            </View>
          ) : null}
          <Composer
          room={room}
          members={members.data ?? []}
          meId={me?.id ?? null}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onSend={send}
          fill={fill}
        />
        </>
      );
    } else {
      footer = (
        <View style={{ paddingHorizontal: gutter, paddingVertical: spacing.md }}>
          <Notice
            icon={room.banned ? "block" : "lock-outline"}
            text={
              room.banned
                ? t("mobile.chat.cantPost", "You can't post in this room.")
                : room.status === "ARCHIVED"
                  ? t("mobile.chat.archivedReadOnly", "This room is archived — you can read, but not post.")
                  : t("mobile.chat.readOnly", "This room is read-only for you.")
            }
          />
        </View>
      );
    }
  }

  const sheetActions = target ? actionsFor(target) : [];
  const memberLabel = memberCount(t, room.memberCount);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <PageHeader
        area="chat"
        title={roomTitle(room)}
        right={
          <IconButton
            icon="more-horiz"
            badge={room.pendingRequests || undefined}
            label={
              room.pendingRequests
                ? t.plural(
                    "mobile.chat.roomMenuRequestsA11y",
                    room.pendingRequests,
                    { one: "Room menu: rules, who's here, crisis help. {count} join request waiting", other: "Room menu: rules, who's here, crisis help. {count} join requests waiting" },
                  )
                : t("mobile.chat.roomMenuA11y", "Room menu: rules, crisis help, leave")
            }
            tone="glass"
            onPress={() => setMenuOpen(true)}
          />
        }
      >
        <View style={{ gap: spacing.md, marginTop: -spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.xs }}>
            {room.canRead && loaded ? (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.successSoft }}
                accessible
                accessibilityLabel={t.plural("mobile.chat.activeNowA11y", activeNow, { one: "{count} person active now", other: "{count} people active now" })}
              >
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success }} />
                <AppText style={{ fontSize: 13, lineHeight: 17, fontWeight: "700", color: colors.success }}>
                  {t.plural("mobile.chat.activeNow", activeNow, { one: "{count} active now", other: "{count} active now" })}
                </AppText>
              </View>
            ) : null}
            <Pressable
              onPress={() => router.push({ pathname: "/chatrooms/[slug]/members", params: { slug } })}
              accessibilityRole="link"
              accessibilityLabel={t("mobile.chat.whosHereA11y", "Who's here, {members}", { members: memberLabel })}
              hitSlop={8}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
                {[memberLabel, room.slowModeSeconds > 0 ? t("mobile.chat.slowMode", "{seconds}s slow mode", { seconds: t.number(room.slowModeSeconds) }) : null].filter(Boolean).join(" · ")}
              </AppText>
            </Pressable>
            {room.tier !== "PUBLIC" ? <StatusPill label={tier.label} color={tier.color} /> : null}
          </View>
          {showHelp ? (
            <Button
              title={help.result ? t("mobile.chat.helpOnTheWay", "Help is on the way") : t("mobile.chat.needHelpNow", "I need help now")}
              icon="phone"
              variant="danger"
              accessibilityLabel={t("mobile.chat.needHelpNow", "I need help now")}
              accessibilityHint={t("mobile.chat.needHelpNowHint", "Alerts the room's moderators and shows crisis lines")}
              onPress={() => void askForHelp()}
            />
          ) : null}
          {room.canRead ? <PinnedBar pinned={room.pinned} /> : null}
          {room.tier === "PUBLIC" && !room.isMember && !room.banned && room.canPost ? (
            <View style={[card, { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm, padding: spacing.md, borderRadius: 16 }]}>
              <AppText variant="caption" tone="muted" style={{ flex: 1, minWidth: 160 }}>
                {t("mobile.chat.guestBanner", "You're reading as a guest. Join to keep it in “Your rooms” — or just say hello.")}
              </AppText>
              <Button title={t("mobile.chat.join", "Join")} size="sm" variant="secondary" loading={join.isPending} onPress={() => join.mutate()} />
            </View>
          ) : null}
          {tl.live.supported && loaded && !tl.live.connected ? (
            <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
              {t("mobile.chat.reconnecting", "Reconnecting…")}
            </AppText>
          ) : null}
        </View>
      </PageHeader>

      <View style={{ flex: 1 }}>{body}</View>
      {footer}

      <MessageActionSheet
        visible={!!target}
        preview={
          target
            ? t("mobile.chat.actionPreview", "{name}: {body}", {
                name: target.isOwn ? t("mobile.chat.you", "You") : displayName(target),
                body: target.body || t("mobile.chat.photoPreview", "Photo"),
              })
            : ""
        }
        reactions={target && canReact && !target.local ? target.reactions : null}
        onReact={(emoji) => target && void tl.react(target.id, emoji)}
        actions={sheetActions}
        onClose={() => setTarget(null)}
      />
      <ReportSheet
        visible={!!reportId}
        title={t("mobile.feed.reportThisMessage", "Report this message")}
        onClose={() => setReportId(null)}
        onSubmit={(b) => (reportId ? tl.report(reportId, b.reason, b.notes) : Promise.reject(new Error("No message")))}
      />
      <ActionSheet visible={menuOpen} title={roomTitle(room)} actions={menuActions} onClose={() => setMenuOpen(false)} />
      <RoomRulesSheet room={room} visible={rulesOpen} onClose={() => setRulesOpen(false)} />
      <CrisisHelpSheet visible={help.open} result={help.result} error={help.error} onRetry={firePanic} onClose={() => setHelp((h) => ({ ...h, open: false }))} />
    </KeyboardAvoidingView>
  );
}

function Notice({ icon, text }: { icon: "block" | "lock-outline" | "inventory-2" | "hourglass-empty" | "verified-user"; text: string }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  return (
    <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: 16 }]}>
      <Icon name={icon} size={20} color={gold} />
      <AppText variant="label" tone="muted" style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}
