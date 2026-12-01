/**
 * A chat room.
 *  GET  /api/user/chatrooms/[slug]                 room + permissions (canRead / canPost / isModerator / banned)
 *  POST …/join                                     join CTA (locked rooms, guest banner in PUBLIC rooms);
 *                                                  CRISIS / CAVALRY → "Request sent" until a moderator approves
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
 */
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Composer,
  CrisisHelpSheet,
  MessageActionSheet,
  MessageBubble,
  PinnedBar,
  RoomEmoji,
  buildTimelineRows,
  displayName,
  isCalmTier,
  plural,
  roomColor,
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
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Chip, ErrorView, GradientButton, Icon, IconButton, LoadingView, PageHeader, promptText, StatusPill, usePageGutter } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

export default function ChatRoomScreen() {
  const { slug: raw } = useLocalSearchParams<{ slug: string }>();
  const slug = typeof raw === "string" ? raw : "";
  const { colors } = useTheme();
  const room = useChatRoom(slug);

  if (room.data) return <Room room={room.data} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <PageHeader area="chat" title="Chat room 💬" />
      {room.isError ? (
        <ErrorView error={room.error} onRetry={() => void room.refetch()} />
      ) : (
        <LoadingView />
      )}
    </View>
  );
}

const OPENERS: Record<"calm" | "open", readonly string[]> = {
  calm: ["Hi, I'm new here 👋", "Rough day today — just wanted to say hi", "How is everyone holding up? 🌿"],
  open: ["Good morning, everyone! ☀️", "What's one good thing from your day?", "Hi! Happy to be here 👋"],
};

function rulesOf(text: string | null): string[] {
  if (!text) return [];
  const lines = text.split(/\n+/).map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  return text
    .split(/\.\s+/)
    .map((s) => s.trim().replace(/\.$/, ""))
    .filter(Boolean)
    .map((s) => `${s}.`);
}

function Room({ room }: { room: M.ChatRoomDetail }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("chat");
  const gutter = usePageGutter();
  const tiers = useTierStyles();
  const tier = tiers[room.tier];
  const calm = isCalmTier(room.tier);
  const me = useSession((s) => s.user);
  const slug = room.slug;

  const t = useRoomTimeline(slug, { canRead: room.canRead, isMember: room.isMember, autoJoins: room.tier === "PUBLIC" && !room.isMember });
  const members = useChatMembers(slug, room.canRead);
  const join = useJoinRoom(slug);
  const cancelRequest = useLeaveRoom(slug);
  const panic = usePanic(slug);

  const [target, setTarget] = useState<TimelineMessage | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<M.ChatMessage | null>(null);
  const [fill, setFill] = useState<{ text: string; n: number } | null>(null);
  const [help, setHelp] = useState<{ open: boolean; result: M.ChatPanicResponse | null; error: string | null }>({ open: false, result: null, error: null });

  const rows = useMemo(() => buildTimelineRows(t.messages), [t.messages]);
  const listRef = useRef<FlatList<TimelineRow>>(null);
  const send = useCallback(
    (input: SendInput) => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
      return t.send(input);
    },
    [t.send],
  );
  const canReact = room.canRead && !room.banned;
  const showComposer = room.canRead && room.canPost;
  const showHelp = calm;

  /* ── panic ── */
  const firePanic = useCallback(() => {
    setHelp({ open: true, result: null, error: null });
    panic.mutate(undefined, {
      onSuccess: (r) => setHelp({ open: true, result: r, error: null }),
      onError: (e) => setHelp({ open: true, result: null, error: errorMessage(e) }),
    });
  }, [panic]);

  const askForHelp = async () => {
    // Already alerted on this visit: just show the help again (the server has no rate limit).
    if (help.result) return setHelp((h) => ({ ...h, open: true }));
    const ok = await confirmAction({
      title: "Ask for help now? 🫶",
      message: "We'll quietly alert this room's moderators and show you crisis lines you can call or text right away.",
      confirmText: "Get help",
      cancelText: "Not now",
    });
    if (ok) firePanic();
  };

  /* ── message actions ── */
  const actionsFor = (m: TimelineMessage): MessageAction[] => {
    if (m.local) {
      return m.local.status === "failed"
        ? [
            { key: "retry", label: "Try sending again", icon: "refresh", onPress: () => t.retry(m.id) },
            { key: "discard", label: "Discard", icon: "delete-outline", destructive: true, onPress: () => t.discard(m.id) },
          ]
        : [];
    }
    const list: MessageAction[] = [];
    if (showComposer) list.push({ key: "reply", label: "Reply", icon: "reply", onPress: () => setReplyTo(m) });
    if (!m.isOwn && !m.isAnonymous && m.authorId) {
      const id = m.authorId;
      list.push({ key: "profile", label: `View ${m.authorName}'s profile`, icon: "person-outline", onPress: () => router.push({ pathname: "/u/[id]", params: { id } }) });
    }
    if (m.isOwn) {
      list.push({
        key: "edit",
        label: "Edit",
        icon: "edit",
        onPress: () =>
          void promptText({ title: "Edit message ✏️", initial: m.body, required: true, multiline: true, confirmText: "Save" }).then((text) => {
            if (text !== null && text.trim() !== m.body) void t.edit(m.id, text);
          }),
      });
      list.push({
        key: "delete",
        label: "Delete",
        hint: "Removes it for everyone",
        icon: "delete-outline",
        destructive: true,
        onPress: () =>
          void confirmAction({ title: "Delete this message?", message: "It's removed for everyone, along with its reactions. This can't be undone.", confirmText: "Delete", destructive: true }).then(
            (ok) => ok && void t.deleteOwn(m.id),
          ),
      });
    } else {
      list.push({ key: "report", label: "Report", hint: "Privately flag it for the team", icon: "flag", destructive: true, onPress: () => setReportId(m.id) });
    }
    if (room.isModerator) {
      list.push({ key: "pin", label: m.isPinned ? "Unpin" : "Pin to the top", icon: "push-pin", moderator: true, onPress: () => void t.moderate(m.id, m.isPinned ? "unpin" : "pin") });
      if (m.pending) list.push({ key: "approve", label: "Approve", icon: "check-circle-outline", moderator: true, onPress: () => void t.moderate(m.id, "approve") });
      list.push({
        key: "remove",
        label: "Remove from room",
        hint: "Hidden for everyone; kept for admin review",
        icon: "remove-circle-outline",
        destructive: true,
        moderator: true,
        onPress: () =>
          void confirmAction({ title: "Remove this message?", message: "It's hidden from the room and kept for the admin team to review.", confirmText: "Remove", destructive: true }).then(
            (ok) => ok && void t.moderate(m.id, "remove"),
          ),
      });
    }
    return list;
  };

  const renderRow = ({ item }: { item: TimelineRow }) =>
    item.kind === "day" ? (
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginVertical: spacing.md }} accessibilityRole="header">
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <AppText variant="micro" tone="muted" style={{ textTransform: "uppercase" }}>
          {item.label}
        </AppText>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>
    ) : (
      <MessageBubble
        m={item.m}
        first={item.first}
        last={item.last}
        calm={calm}
        canReact={canReact}
        onLongPress={setTarget}
        onReact={(id, emoji) => void t.react(id, emoji)}
        onRetry={t.retry}
        onDiscard={t.discard}
      />
    );

  const tint = roomColor(room.color, tier.color);
  const loaded = !!t.query.data;

  /* ── body ── */
  let body: React.ReactNode;
  if (!room.canRead) {
    const rules = rulesOf(room.rulesText);
    body = (
      <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: spacing.xxl, gap: spacing.lg }}>
        <View style={{ alignItems: "center", gap: spacing.sm, paddingTop: spacing.md }}>
          <RoomEmoji emoji={room.emoji} color={tint} size={72} />
          {room.tier !== "PUBLIC" ? <StatusPill label={`${tier.emoji} ${tier.label}`} color={tier.color} /> : null}
          {room.description ? (
            <AppText align="center" tone="muted">
              {room.description}
            </AppText>
          ) : null}
        </View>
        {rules.length ? (
          <View style={{ padding: spacing.md, gap: spacing.sm, borderRadius: radius.xl - 2, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: alpha(a.color, "0D") }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              Room rules
            </AppText>
            {rules.map((r) => (
              <View key={r} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                <Icon name="check-circle" size={18} color={a.text} />
                <AppText style={{ flex: 1 }}>{r}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        {room.banned ? (
          <Notice icon="block" text="You can't post in this room. If you think this is a mistake, contact the World We Care team." />
        ) : room.status === "ARCHIVED" ? (
          <Notice icon="inventory-2" text="This room is archived, so it can't take new members." />
        ) : room.requestPending ? (
          <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
            <Notice icon="hourglass-empty" text="Request sent — pending. A moderator reviews every request to keep this room safe. We'll notify you when you're in." />
            <Button
              title="Cancel request"
              variant="tonal"
              color={a.color}
              textColor={a.text}
              loading={cancelRequest.isPending}
              accessibilityLabel="Cancel your request to join this room"
              onPress={() =>
                void confirmAction({ title: "Cancel your request?", message: "You can ask to join again any time.", confirmText: "Cancel request", cancelText: "Keep it" }).then(
                  (ok) => ok && cancelRequest.mutate(),
                )
              }
            />
          </View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <AppText align="center" variant="caption" tone="muted">
              {room.joinNeedsApproval
                ? "A moderator approves each new member, so it stays a safe space."
                : calm
                  ? "Members only, so it stays a safe space. Joining is instant."
                  : "Join to read and post. It's instant."}
            </AppText>
            <GradientButton
              title={room.joinNeedsApproval ? "Request to join" : "Join room"}
              loadingTitle={room.joinNeedsApproval ? "Sending…" : "Joining…"}
              loading={join.isPending}
              icon="group-add"
              gradient={[a.strong, a.deep]}
              onPress={() => join.mutate()}
            />
          </View>
        )}
      </ScrollView>
    );
  } else if (t.query.isError && !loaded) {
    body = <ErrorView error={t.query.error} onRetry={() => void t.query.refetch()} />;
  } else if (!loaded) {
    body = <LoadingView />;
  } else if (!rows.length) {
    body = (
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end", paddingHorizontal: gutter, paddingBottom: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl - 2, borderWidth: 1, borderStyle: "dashed", borderColor: alpha(a.color, "66"), backgroundColor: alpha(a.color, "0F") }}>
          <AppText style={{ fontSize: 40, lineHeight: 48 }} accessibilityElementsHidden importantForAccessibility="no">
            👋
          </AppText>
          <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700" }} align="center">
            Say hello 👋
          </AppText>
          <AppText tone="muted" align="center">
            {showComposer ? "It's quiet in here. Start the conversation — pick an opener or write your own." : "No messages yet."}
          </AppText>
          {showComposer ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm, marginTop: spacing.xs }}>
              {OPENERS[calm ? "calm" : "open"].map((o) => (
                <Chip key={o} label={o} color={a.color} textColor={a.text} onPress={() => setFill((f) => ({ text: o, n: (f?.n ?? 0) + 1 }))} />
              ))}
            </View>
          ) : null}
        </View>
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
        onEndReached={t.loadOlder}
        onEndReachedThreshold={0.4}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingVertical: spacing.md }}
        ListFooterComponent={
          t.loadingOlder ? (
            <ActivityIndicator color={a.color} style={{ marginVertical: spacing.md }} />
          ) : !t.hasOlder ? (
            <AppText variant="caption" tone="subtle" align="center" style={{ marginVertical: spacing.lg }}>
              {`The start of ${room.name} ${room.emoji ?? "💬"}`}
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
                🛡️ Your first message here is reviewed by a moderator before others can see it.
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
        <View style={{ paddingHorizontal: gutter, paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Notice
            icon={room.banned ? "block" : "lock-outline"}
            text={room.banned ? "You can't post in this room." : room.status === "ARCHIVED" ? "This room is archived — you can read, but not post." : "This room is read-only for you."}
          />
        </View>
      );
    }
  }

  const sheetActions = target ? actionsFor(target) : [];
  const subtitle = [plural(room.memberCount, "member"), room.tier !== "PUBLIC" ? `${tier.emoji} ${tier.label}` : null, room.slowModeSeconds > 0 ? `🐢 ${room.slowModeSeconds}s slow mode` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.ground }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <PageHeader
        area="chat"
        title={roomTitle(room)}
        subtitle={subtitle}
        right={
          <View>
            <IconButton
              icon="groups"
              label={room.pendingRequests ? `Who's here, ${plural(room.memberCount, "member")}. ${plural(room.pendingRequests, "join request")} waiting` : `Who's here, ${plural(room.memberCount, "member")}`}
              tone="glass"
              onPress={() => router.push({ pathname: "/chatrooms/[slug]/members", params: { slug } })}
            />
            {room.pendingRequests ? (
              <View pointerEvents="none" style={{ position: "absolute", top: 2, right: 2, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: statusColors.warning }}>
                <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "800", color: colors.onHero }}>{room.pendingRequests > 99 ? "99+" : room.pendingRequests}</AppText>
              </View>
            ) : null}
          </View>
        }
      >
        {showHelp || (room.canRead && room.pinned.length) || (room.tier === "PUBLIC" && !room.isMember && !room.banned && room.canPost) || (t.live.supported && loaded && !t.live.connected) ? (
          <View style={{ gap: spacing.sm }}>
            {showHelp ? (
              <Pressable
                onPress={() => void askForHelp()}
                accessibilityRole="button"
                accessibilityLabel="I need help now"
                accessibilityHint="Alerts the room's moderators and shows crisis lines"
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                  minHeight: 44,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.pill,
                  borderWidth: 1,
                  borderColor: alpha(statusColors.danger, "40"),
                  backgroundColor: alpha(statusColors.danger, pressed ? "1F" : "12"),
                })}
              >
                <AppText style={{ fontSize: 16, lineHeight: 20 }}>🫶</AppText>
                <AppText variant="label" style={{ flex: 1, color: colors.text }}>
                  I need help now
                </AppText>
                <AppText variant="caption" tone="muted">
                  {help.result ? "Help is on the way" : "Talk to someone"}
                </AppText>
                <Icon name="chevron-right" size={18} />
              </Pressable>
            ) : null}
            {room.canRead ? <PinnedBar pinned={room.pinned} /> : null}
            {room.tier === "PUBLIC" && !room.isMember && !room.banned && room.canPost ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.sm, paddingLeft: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(a.color, "12"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
                <AppText variant="caption" style={{ flex: 1 }}>
                  You're reading as a guest. Join to keep it in “Your rooms” — or just say hello.
                </AppText>
                <Button title="Join" size="sm" variant="tonal" color={a.color} textColor={a.text} loading={join.isPending} onPress={() => join.mutate()} />
              </View>
            ) : null}
            {t.live.supported && loaded && !t.live.connected ? (
              <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
                Reconnecting…
              </AppText>
            ) : null}
          </View>
        ) : null}
      </PageHeader>

      <View style={{ flex: 1 }}>{body}</View>
      {footer}

      <MessageActionSheet
        visible={!!target}
        preview={target ? `${target.isOwn ? "You" : displayName(target)}: ${target.body || "📷 Photo"}` : ""}
        reactions={target && canReact && !target.local ? target.reactions : null}
        onReact={(emoji) => target && void t.react(target.id, emoji)}
        actions={sheetActions}
        onClose={() => setTarget(null)}
      />
      <ReportSheet
        visible={!!reportId}
        what="message"
        onClose={() => setReportId(null)}
        onSubmit={(b) => (reportId ? t.report(reportId, b.reason, b.notes) : Promise.reject(new Error("No message")))}
      />
      <CrisisHelpSheet visible={help.open} result={help.result} error={help.error} onRetry={firePanic} onClose={() => setHelp((h) => ({ ...h, open: false }))} />
    </KeyboardAvoidingView>
  );
}

function Notice({ icon, text }: { icon: "block" | "lock-outline" | "inventory-2" | "hourglass-empty"; text: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border }}>
      <Icon name={icon} size={20} />
      <AppText variant="label" tone="muted" style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}
