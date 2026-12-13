/**
 * One of your requests in the list: kind, status and an unread dot on top,
 * then the subject, and ref · topic · last activity underneath.
 */
import { memo } from "react";
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Emoji, StatusPill, useCardLook } from "@/ui";
import type { Support as S } from "@/types/api-types";
import { categoryMeta, supportKindMeta, targetLabel, TICKET_STATUS } from "../labels";

export interface TicketCardProps {
  ticket: S.TicketSummary;
  onPress: () => void;
}

export const TicketCard = memo(function TicketCard({ ticket, onPress }: TicketCardProps) {
  const { spacing, gold, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  const kind = supportKindMeta(ticket.kind);
  const status = TICKET_STATUS[ticket.status];
  const cat = categoryMeta(ticket.category);
  const target = targetLabel(ticket.targetType);
  const topic = cat ? t.msg(cat.label) : target ? t.msg(target) : null;
  const meta = [ticket.ref, topic, timeAgo(ticket.lastMessageAt)].filter(Boolean).join(" · ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        ticket.unread ? t("mobile.support.unreadA11y", "New reply") : null,
        t("mobile.support.cardA11y", "{kind}, {status}: {subject}. Open", { kind: t.msg(kind.short), status: t.msg(status.label), subject: ticket.subject }),
      ]
        .filter(Boolean)
        .join(". ")}
      style={({ pressed }) => [card, { padding: spacing.lg - 2, gap: spacing.sm, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm + 2, rowGap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Emoji size={16} color={gold}>
            {kind.emoji}
          </Emoji>
          <AppText style={{ color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>{t.msg(kind.short)}</AppText>
        </View>
        <StatusPill label={t.msg(status.label)} color={status.color} />
        <View style={{ flex: 1 }} />
        {ticket.unread ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.danger }} />
            <AppText style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "700", color: colors.danger }}>{t("mobile.support.newReply", "New reply")}</AppText>
          </View>
        ) : null}
      </View>

      <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: ticket.unread ? "800" : "700" }} numberOfLines={2}>
        {ticket.subject}
      </AppText>

      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
        {meta}
      </AppText>
    </Pressable>
  );
});
