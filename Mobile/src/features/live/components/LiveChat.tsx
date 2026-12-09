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
import { alpha, fonts, useTheme } from "@/theme";
import { AppText, Avatar, ErrorView, Icon, LoadingView, PullRefresh, useCardLook } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";
import { ReportSheet } from "@/features/feed";
import { sendReport } from "@/features/feed/components/ReportButton";
import { LIVE_COMMENT_MAX } from "../api";
import type { LiveChatItem, useLiveChat } from "../hooks";

type Chat = ReturnType<typeof useLiveChat>;

/** One chat line from the design: avatar, bold name, then the message in the muted colour. */
const ChatRow = memo(function ChatRow({ c, onRemove, onReport, ownerUserId }: { c: LiveChatItem; onRemove: (c: LiveChatItem) => void; onReport?: (c: LiveChatItem) => void; ownerUserId: string | null }) {
  const { colors, spacing, radius, gold } = useTheme();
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
      style={{ flexDirection: "row", gap: spacing.md - 2, alignItems: "center", paddingVertical: spacing.xs + 2, opacity: c.pending ? 0.6 : 1 }}
    >
      <Avatar uri={c.authorAvatar} name={c.authorName} size={30} />
      <View style={{ flex: 1 }}>
        <AppText style={{ fontSize: 15, lineHeight: 21, color: colors.textMuted }}>
          <AppText style={{ fontSize: 15, lineHeight: 21, fontWeight: "700", color: colors.text }}>{c.authorName}</AppText>
          {host ? (
            <AppText style={{ fontSize: 11, lineHeight: 21, fontWeight: "700", letterSpacing: 0.8, color: gold }}>
              {"  "}
              {t("mobile.live.hostBadge", "HOST")}
            </AppText>
          ) : null}
          {" "}
          {c.body}
          {c.pending ? (
            <AppText variant="caption" tone="subtle">
              {"  "}
              {t("mobile.live.sending", "Sending…")}
            </AppText>
          ) : null}
        </AppText>
      </View>
      {removable ? (
        <Pressable onPress={() => onRemove(c)} accessibilityRole="button" accessibilityLabel={t("mobile.live.removeCommentBy", "Remove comment by {name}", { name: c.authorName })} hitSlop={spacing.sm} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.pill }}>
          <Icon name="delete-outline" size={18} color={colors.textSubtle} />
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
  const { colors, spacing, radius, gold, scheme } = useTheme();
  const card = useCardLook();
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
    <View style={[{ ...card, flex: 1, minHeight: 260, overflow: "hidden" }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md + 2, paddingTop: spacing.md, paddingBottom: spacing.xs }}>
        <AppText variant="group" accessibilityRole="header" style={{ flex: 1, color: gold, textTransform: "uppercase" }}>
          {t("mobile.live.chatTitle", "Live chat")}
        </AppText>
        {chat.realtime ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }} accessible accessibilityLabel={t("mobile.live.updatingLive", "Updating live")}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success }} />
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
        contentContainerStyle={{ paddingHorizontal: spacing.md + 2, paddingVertical: spacing.xs, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        refreshControl={onRefresh ? <PullRefresh refreshing={chat.isRefetching} onRefresh={onRefresh} tintColor={gold} colors={[colors.brand]} /> : undefined}
        ListEmptyComponent={
          chat.isPending ? (
            <LoadingView />
          ) : chat.isError ? (
            <ErrorView error={chat.error} onRetry={() => void chat.refetch()} />
          ) : (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xs, padding: spacing.lg }}>
              <Icon name="chat-bubble-outline" size={28} color={gold} />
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
        <View style={{ padding: spacing.sm + 2, paddingTop: spacing.xs, gap: spacing.xxs }}>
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
              style={{ flex: 1, minHeight: 44, maxHeight: 110, paddingHorizontal: spacing.md + 2, paddingVertical: spacing.sm + spacing.xxs, borderRadius: radius.xl, borderWidth: 1, borderColor: scheme === "dark" ? "rgba(255,255,255,0.1)" : colors.border, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.05)" : colors.surfaceMuted, color: colors.text, fontSize: 15, fontFamily: fonts.regular }}
            />
            <Pressable
              onPress={() => void send()}
              disabled={!text.trim() || sending}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.live.sendComment", "Send comment")}
              accessibilityState={{ disabled: !text.trim() || sending }}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: text.trim() ? colors.accent : alpha(colors.accent, "33"), transform: [{ scale: pressed ? 0.94 : 1 }] })}
            >
              <Icon name="send" size={20} color={text.trim() ? colors.onAccent : colors.textMuted} />
            </Pressable>
          </View>
          {left <= 100 ? (
            <AppText variant="caption" style={{ color: left <= 20 ? colors.danger : colors.textMuted, textAlign: "right", paddingRight: 52 }} accessibilityLiveRegion="polite">
              {t.plural("mobile.live.charsLeft", left, { one: "{count} character left", other: "{count} characters left" })}
            </AppText>
          ) : null}
        </View>
      ) : closedNote ? (
        <View style={{ padding: spacing.md }}>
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
        <View key={c.id} style={{ maxWidth: "85%", paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.xxs + 1, borderRadius: radius.md, backgroundColor: "rgba(20,18,30,0.6)" }}>
          <AppText numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: colors.onHero }}>
            <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "700", color: colors.onHeroMuted }}>{c.authorName} </AppText>
            {c.body}
          </AppText>
        </View>
      ))}
    </View>
  );
}
