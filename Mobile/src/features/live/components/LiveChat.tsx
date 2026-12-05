/**
 * Live chat panel: comments oldest → newest (auto-scrolls to the newest),
 * composer with a 500-character limit, remove for the author and the
 * broadcaster (`canRemove`). Removals by others reach open chats within
 * a few seconds (SSE `removed` / polling `removedSince`). Anyone else's
 * comment can be reported with a long-press (to the team's report queue).
 */
import { memo, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Emoji, ErrorView, Icon, LoadingView, PullRefresh } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";
import { ReportSheet } from "@/features/feed";
import { sendReport } from "@/features/feed/components/ReportButton";
import { LIVE_COMMENT_MAX } from "../api";
import type { LiveChatItem, useLiveChat } from "../hooks";

type Chat = ReturnType<typeof useLiveChat>;

const ChatRow = memo(function ChatRow({ c, onRemove, onReport, ownerUserId }: { c: LiveChatItem; onRemove: (c: LiveChatItem) => void; onReport?: (c: LiveChatItem) => void; ownerUserId: string | null }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
  const t = useT();
  const host = !!c.authorUserId && c.authorUserId === ownerUserId;
  const removable = c.canRemove && !c.pending;
  const reportable = !removable && !c.isMine && !c.pending && !!onReport;
  return (
    <Pressable
      onLongPress={removable ? () => onRemove(c) : reportable ? () => onReport?.(c) : undefined}
      disabled={!removable && !reportable}
      accessibilityRole="text"
      accessibilityLabel={host ? t("mobile.live.chatRowHostA11y", "{name}, host: {body}", { name: c.authorName, body: c.body }) : t("mobile.live.chatRowA11y", "{name}: {body}", { name: c.authorName, body: c.body })}
      accessibilityHint={removable ? t("mobile.live.longPressRemove", "Long-press to remove") : reportable ? t("mobile.live.longPressReport", "Long-press to report") : undefined}
      style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", paddingVertical: spacing.xs + spacing.xxs, opacity: c.pending ? 0.6 : 1 }}
    >
      <Avatar uri={c.authorAvatar} name={c.authorName} size={28} ringColor={host ? a.strong : undefined} />
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, flexWrap: "wrap" }}>
          <AppText variant="label" style={{ color: host ? a.text : colors.text, flexShrink: 1 }}>
            {c.authorName}
          </AppText>
          {host ? (
            <View style={{ paddingHorizontal: spacing.xs + spacing.xxs, borderRadius: radius.pill, backgroundColor: alpha(a.color, "22") }}>
              <AppText variant="pill" style={{ color: a.text }}>{t("mobile.live.hostBadge", "HOST")}</AppText>
            </View>
          ) : null}
          <AppText variant="caption" tone="subtle">
            {c.pending ? t("mobile.live.sending", "Sending…") : timeAgo(c.createdAt)}
          </AppText>
        </View>
        <AppText style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{c.body}</AppText>
      </View>
      {removable ? (
        <Pressable onPress={() => onRemove(c)} accessibilityRole="button" accessibilityLabel={t("mobile.live.removeCommentBy", "Remove comment by {name}", { name: c.authorName })} hitSlop={spacing.sm} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
          <Icon name="delete-outline" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
});

export interface LiveChatProps {
  chat: Chat;
  stream: L.LiveStreamCard;
  /** Pull-to-refresh: refetch the stream as well as the chat. */
  onRefresh?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function LiveChat({ chat, stream, onRefresh, style }: LiveChatProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
  const t = useT();
  const list = useRef<FlatList<LiveChatItem>>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [reporting, setReporting] = useState<LiveChatItem | null>(null);
  const count = chat.items.length;

  useEffect(() => {
    if (count) requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
  }, [count]);

  const remove = async (c: LiveChatItem) => {
    const theirs = !c.isMine;
    if (!(await confirmAction({
        title: t("mobile.live.removeCommentTitle", "Remove this comment?"),
        message: theirs ? t("mobile.live.removeCommentTheirsLive", "It disappears for everyone watching within a few seconds.") : undefined,
        confirmText: t("mobile.live.remove", "Remove"),
        destructive: true,
      }))) return;
    void chat.remove(c.id);
  };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setText("");
    setSending(true);
    const ok = await chat.send(body);
    setSending(false);
    if (!ok) setText((cur) => cur || body);
  };

  const ended = stream.status === "ENDED";
  const closedNote = ended
    ? t("mobile.live.chatClosed", "Chat closed — this broadcast has ended.")
    : !chat.canPost && stream.status === "IDLE"
      ? t("mobile.live.chatOpensSoon", "Chat opens when the broadcast starts.")
      : null;
  const left = LIVE_COMMENT_MAX - text.length;

  return (
    <View style={[{ flex: 1, minHeight: 260, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden" }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <AppText variant="cardTitle" accessibilityRole="header" style={{ flex: 1 }}>
          {t("mobile.live.chatTitle", "Live chat")}
        </AppText>
        {chat.realtime ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }} accessible accessibilityLabel={t("mobile.live.updatingLive", "Updating live")}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: a.strong }} />
            <AppText variant="caption" tone="muted">
              {t("mobile.live.live", "Live")}
            </AppText>
          </View>
        ) : null}
      </View>

      <FlatList
        ref={list}
        data={chat.items}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <ChatRow c={item} onRemove={(c) => void remove(c)} onReport={setReporting} ownerUserId={stream.ownerUserId} />}
        contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        refreshControl={onRefresh ? <PullRefresh refreshing={chat.isRefetching} onRefresh={onRefresh} tintColor={a.color} colors={[a.strong]} /> : undefined}
        ListEmptyComponent={
          chat.isPending ? (
            <LoadingView />
          ) : chat.isError ? (
            <ErrorView error={chat.error} onRetry={() => void chat.refetch()} />
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xs, padding: spacing.lg }}>
              <Emoji size="xl">👋</Emoji>
              <AppText variant="label" align="center">
                {ended
                  ? t("mobile.live.chatEmptyEnded", "Nobody chatted during this one")
                  : stream.isMine
                    ? t("mobile.live.chatEmptyMine", "Your chat will appear here")
                    : t("mobile.live.chatEmptySayHello", "Say hello")}
              </AppText>
              <AppText variant="caption" tone="muted" align="center">
                {ended
                  ? t("mobile.live.chatEmptyEndedHint", "Catch the next one live.")
                  : stream.isMine
                    ? t("mobile.live.chatEmptyMineHint", "You can remove anything that doesn't belong.")
                    : t("mobile.live.chatEmptyHint", "Be kind — a real person is on the other side of the camera.")}
              </AppText>
            </View>
          )
        }
      />

      {chat.canPost && !ended ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.sm, gap: spacing.xxs }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t("mobile.live.chatPlaceholder", "Say something kind…")}
              placeholderTextColor={colors.textSubtle}
              maxLength={LIVE_COMMENT_MAX}
              multiline
              returnKeyType="send"
              blurOnSubmit
              onSubmitEditing={() => void send()}
              accessibilityLabel={t("mobile.live.writeComment", "Write a comment")}
              style={{ flex: 1, minHeight: 44, maxHeight: 110, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + spacing.xxs, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, color: colors.text, fontSize: 15 }}
            />
            <Pressable
              onPress={() => void send()}
              disabled={!text.trim() || sending}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.live.sendComment", "Send comment")}
              accessibilityState={{ disabled: !text.trim() || sending }}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: text.trim() ? a.strong : alpha(a.color, "33"), transform: [{ scale: pressed ? 0.94 : 1 }] })}
            >
              <Icon name="send" size={20} color={colors.onHero} />
            </Pressable>
          </View>
          {left <= 100 ? (
            <AppText variant="caption" style={{ color: left <= 20 ? colors.danger : colors.textMuted, textAlign: "right", paddingRight: 52 }} accessibilityLiveRegion="polite">
              {t.plural("mobile.live.charsLeft", left, { one: "{count} character left", other: "{count} characters left" })}
            </AppText>
          ) : null}
        </View>
      ) : closedNote ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.md }}>
          <AppText variant="caption" tone="muted" align="center">
            {closedNote}
          </AppText>
        </View>
      ) : null}
      <ReportSheet
        visible={!!reporting}
        title={t("mobile.live.reportComment", "Report this comment")}
        onClose={() => setReporting(null)}
        onSubmit={(b) => sendReport("LIVE_COMMENT", reporting?.id ?? "", b)}
      />
    </View>
  );
}

/** Latest few lines over the broadcaster's stage, so they can read along. */
export function ChatOverlay({ items }: { items: readonly L.LiveComment[] }) {
  const { colors, spacing, radius } = useTheme();
  const last = items.slice(-3);
  if (!last.length) return null;
  return (
    <View style={{ gap: spacing.xs, alignItems: "flex-start" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {last.map((c) => (
        <View key={c.id} style={{ maxWidth: "80%", paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs + 1, borderRadius: radius.md, backgroundColor: colors.scrim }}>
          <AppText numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: colors.onHero }}>
            <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "700", color: colors.onHeroMuted }}>{c.authorName} </AppText>
            {c.body}
          </AppText>
        </View>
      ))}
    </View>
  );
}
