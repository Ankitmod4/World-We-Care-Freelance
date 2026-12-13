/**
 * One of your requests: GET /api/user/support/tickets/[id] (id or ref; 404
 * when it isn't yours). Opening it marks the team's replies read.
 *
 * Top to bottom: the request (kind, status, subject, topic, ref), where it
 * stands, the conversation, a reply box (while `canReply`; replying to a
 * resolved request reopens it) and "This is sorted", which closes it.
 */
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import {
  categoryMeta,
  sameAuthorAbove,
  SUPPORT_LIMITS,
  supportKindMeta,
  targetLabel,
  ThreadMessage,
  TICKET_STATUS,
  useCloseTicket,
  useReplyTicket,
  useTicket,
} from "@/features/support";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Emoji, EmptyState, ErrorView, GroupHeading, Icon, type IconName, LoadingView, Page, StatusPill, TextField, toast, useCardLook } from "@/ui";
import type { Support as S } from "@/types/api-types";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/support" as Href));

/** A tinted box with an icon, a title and a line or two. */
function Notice({ tone, icon, title, children }: { tone: keyof typeof statusColors; icon: IconName; title: string; children?: ReactNode }) {
  const { spacing, radius } = useTheme();
  const status = useStatusColors();
  return (
    <View accessibilityRole="summary" style={{ gap: spacing.xs + 2, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors[tone], "1A") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name={icon} size={18} color={status.text[tone]} />
        <AppText style={{ flex: 1, fontWeight: "700", color: status.text[tone] }}>{title}</AppText>
      </View>
      {typeof children === "string" ? <AppText style={{ fontSize: 14, lineHeight: 20 }}>{children}</AppText> : children}
    </View>
  );
}

export default function SupportTicketScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const q = useTicket(id);

  if (!q.data) {
    const missing = !id || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="profile" title={t("mobile.support.detailTitle", "Your request")} back onBack={goBack}>
        {missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.support.missingTitle", "This request isn't here")}
            message={t("mobile.support.missingMessage", "It may belong to another account. Your own requests are all in Help & support.")}
            actionLabel={t("mobile.support.myRequests", "My requests")}
            onAction={() => router.replace("/support" as Href)}
          />
        ) : q.isPending ? (
          <LoadingView />
        ) : (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Page>
    );
  }

  const { ticket, messages, canReply } = q.data;
  const kind = supportKindMeta(ticket.kind);

  return (
    <Page area="profile" title={t.msg(kind.short)} subtitle={ticket.ref} back onBack={goBack} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <TicketHeader ticket={ticket} />
      <Standing ticket={ticket} />
      <Conversation messages={messages} />
      {canReply ? <Reply ticket={ticket} routeId={id} /> : null}
      {ticket.status !== "CLOSED" ? <Sorted ticket={ticket} routeId={id} /> : null}
    </Page>
  );
}

/** Kind and status; subject; topic or what it's about; when it was opened; the ref to quote. */
function TicketHeader({ ticket }: { ticket: S.TicketSummary }) {
  const { spacing, gold, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  const kind = supportKindMeta(ticket.kind);
  const status = TICKET_STATUS[ticket.status];
  const cat = categoryMeta(ticket.category);
  const target = targetLabel(ticket.targetType);

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md - 2 }]}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm + 2, rowGap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Emoji size={18} color={gold}>
            {kind.emoji}
          </Emoji>
          <AppText style={{ color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>{t.msg(kind.short)}</AppText>
        </View>
        <StatusPill label={t.msg(status.label)} color={status.color} />
      </View>

      <AppText accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26, fontWeight: "700" }} selectable>
        {ticket.subject}
      </AppText>

      {cat || target ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={target ? "gpp-maybe" : "label"} size={17} color={colors.textMuted} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 19 }}>
            {[cat ? t.msg(cat.label) : null, target ? t.msg(target) : null].filter(Boolean).join(" · ")}
          </AppText>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name="confirmation-number" size={17} color={colors.textMuted} />
        <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 18 }} selectable>
          {t("mobile.support.refLine", "Reference {ref} · opened {date}", {
            ref: ticket.ref,
            date: t.date(ticket.createdAt, { day: "numeric", month: "long", year: "numeric" }),
          })}
        </AppText>
      </View>
    </View>
  );
}

/** Where it stands, in a sentence. */
function Standing({ ticket }: { ticket: S.TicketSummary }) {
  const t = useT();
  switch (ticket.status) {
    case "OPEN":
      return (
        <Notice tone="gold" icon="hourglass-top" title={t("mobile.support.standingOpenTitle", "With our team")}>
          {t("mobile.support.standingOpen", "We've got it and will answer here. You'll get a notification when we do.")}
        </Notice>
      );
    case "WAITING_MEMBER":
      return (
        <Notice tone="warning" icon="reply" title={t("mobile.support.standingWaitingTitle", "We replied")}>
          {t("mobile.support.standingWaiting", "Have a read below. Reply if you need anything else, or tap “This is sorted” if you're all set.")}
        </Notice>
      );
    case "RESOLVED":
      return (
        <Notice tone="success" icon="check-circle" title={t("mobile.support.standingResolvedTitle", "Marked resolved")}>
          {t("mobile.support.standingResolved", "We think this is sorted. If it isn't, just reply and it opens again.")}
        </Notice>
      );
    case "CLOSED":
      return (
        <Notice tone="neutral" icon="archive" title={t("mobile.support.standingClosedTitle", "Closed")}>
          <View style={{ gap: 8 }}>
            <AppText style={{ fontSize: 14, lineHeight: 20 }}>{t("mobile.support.standingClosed", "This request is closed. If you still need help, start a new one.")}</AppText>
            <Button
              title={t("mobile.support.newRequest", "New request")}
              icon="add"
              variant="secondary"
              size="sm"
              style={{ alignSelf: "flex-start" }}
              onPress={() => router.push("/support/new" as Href)}
            />
          </View>
        </Notice>
      );
  }
}

/** Everything said so far, oldest first. You on the right, the team on the left. */
function Conversation({ messages }: { messages: S.Message[] }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: spacing.xs }}>
      <GroupHeading label={t("mobile.support.conversation", "Conversation")} count={messages.length || undefined} />
      {messages.length ? (
        <View>
          {messages.map((m, i) => (
            <ThreadMessage key={m.id} message={m} side={m.authorType === "MEMBER" ? "right" : "left"} joined={sameAuthorAbove(messages, i)} />
          ))}
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {t("mobile.support.noMessages", "No messages yet.")}
        </AppText>
      )}
    </View>
  );
}

/** Add to the conversation. On a resolved request this reopens it. */
function Reply({ ticket, routeId }: { ticket: S.TicketSummary; routeId: string }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [body, setBody] = useState("");
  const reply = useReplyTicket(routeId);
  const text = body.trim();
  const reopens = ticket.status === "RESOLVED";

  const send = () => {
    if (text.length < SUPPORT_LIMITS.replyMin || reply.isPending) return;
    reply.mutate(text, {
      onSuccess: () => {
        setBody("");
        toast(reopens ? t("mobile.support.replyReopened", "Sent, and the request is open again.") : t("mobile.support.replySent", "Sent. We'll answer here."), "success");
      },
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <TextField
        label={t("mobile.support.replyLabel", "Your reply")}
        value={body}
        onChangeText={(v) => setBody(v.slice(0, SUPPORT_LIMITS.bodyMax))}
        multiline
        placeholder={t("mobile.support.replyPlaceholder", "Add anything that helps, or answer our question")}
        hint={
          reopens
            ? t("mobile.support.replyReopenHint", "Replying opens this request again.")
            : body.length > SUPPORT_LIMITS.bodyMax - 500
              ? `${t.number(body.length)} / ${t.number(SUPPORT_LIMITS.bodyMax)}`
              : undefined
        }
      />
      <Button
        title={reopens ? t("mobile.support.replyAndReopen", "Send and reopen") : t("mobile.support.sendReply", "Send")}
        icon="send"
        size="sm"
        loading={reply.isPending}
        disabled={text.length < SUPPORT_LIMITS.replyMin}
        onPress={send}
        style={{ alignSelf: "flex-start" }}
      />
    </View>
  );
}

/** "This is sorted": the member closes their own request. */
function Sorted({ ticket, routeId }: { ticket: S.TicketSummary; routeId: string }) {
  const { spacing } = useTheme();
  const t = useT();
  const close = useCloseTicket(routeId);

  const run = async () => {
    const ok = await confirmAction({
      title: t("mobile.support.closeTitle", "Is this sorted?"),
      message: t("mobile.support.closeMessage", "We'll close the request. You can't reply to it after that, but you can always start a new one."),
      confirmText: t("mobile.support.closeConfirm", "Yes, close it"),
    });
    if (!ok) return;
    close.mutate(undefined, {
      onSuccess: () => toast(t("mobile.support.closed", "Closed. Glad it's sorted."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  return (
    <View style={{ gap: spacing.xs, alignItems: "center" }}>
      <Button title={t("mobile.support.sorted", "This is sorted")} icon="check-circle" variant="secondary" loading={close.isPending} onPress={() => void run()} />
      <AppText tone="muted" align="center" style={{ fontSize: 12.5, lineHeight: 17 }}>
        {t("mobile.support.lastActivity", "Last activity {ago}", { ago: timeAgo(ticket.lastMessageAt) })}
      </AppText>
    </View>
  );
}
