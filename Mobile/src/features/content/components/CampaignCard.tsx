/**
 * Campaign card for lists (browse, mine, Discover) plus the shared status
 * helper used by the campaign screens.
 */
import { View } from "react-native";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, Icon, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { Cover } from "./Cover";
import { compact } from "../format";

/** Status pill label and colour for a campaign status. */
export function campaignStatusMeta(status: C.CampaignStatus, finished = false): { label: string; color: string } {
  switch (status) {
    case "PENDING":
      return { label: "In review", color: statusColors.warning };
    case "REJECTED":
      return { label: "Not approved", color: statusColors.danger };
    case "DRAFT":
      return { label: "Draft", color: statusColors.neutral };
    case "ARCHIVED":
      return { label: "Archived", color: statusColors.neutral };
    default:
      return finished ? { label: "Finished", color: statusColors.neutral } : { label: "Live", color: statusColors.success };
  }
}

export interface CampaignCardProps {
  campaign: C.CampaignCard;
  onPress?: () => void;
}

export function CampaignCard({ campaign: c, onPress }: CampaignCardProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("campaigns");
  const emoji = c.emoji ?? c.category?.emoji ?? a.emoji;
  const linked = [
    c._count.articles ? `${c._count.articles} ${c._count.articles === 1 ? "article" : "articles"}` : null,
    c._count.events ? `${c._count.events} ${c._count.events === 1 ? "event" : "events"}` : null,
  ].filter((x): x is string => !!x);

  return (
    <Card
      onPress={onPress}
      color={a.color}
      padding={0}
      style={{ overflow: "hidden", gap: 0 }}
      accessibilityLabel={`${c.title}. ${c.supporterCount} supporters${c.supporting ? ". You support this" : ""}${c.finished ? ". Finished" : ""}`}
    >
      <Cover uri={c.coverUrl} emoji={emoji} palette={{ color: a.color, deep: a.deep }} aspectRatio={16 / 8} rounded={0} alt={c.title}>
        <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", gap: spacing.xs, alignItems: "flex-start" }}>
          {c.category ? (
            <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.glassOnMedia }}>
              <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: colors.onHero }} numberOfLines={1}>
                {c.category.emoji ? `${c.category.emoji} ` : ""}
                {c.category.name}
              </AppText>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          {c.supporting ? (
            <View style={{ borderRadius: radius.pill, backgroundColor: colors.surface }}>
              <StatusPill label="Supporting ✓" color={a.strong} />
            </View>
          ) : null}
          {c.finished || c.status !== "PUBLISHED" ? (
            <View style={{ borderRadius: radius.pill, backgroundColor: colors.surface }}>
              <StatusPill {...campaignStatusMeta(c.status, c.finished)} />
            </View>
          ) : null}
        </View>
        {c.coverUrl && c.emoji ? (
          <View style={{ position: "absolute", bottom: -1, left: spacing.md, width: 40, height: 40, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
            <AppText style={{ fontSize: 22, lineHeight: 28 }} accessibilityElementsHidden importantForAccessibility="no">
              {c.emoji}
            </AppText>
          </View>
        ) : null}
      </Cover>

      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <AppText variant="cardTitle" numberOfLines={2}>
          {c.title}
        </AppText>
        {c.summary ? (
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {c.summary}
          </AppText>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, flexWrap: "wrap" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="favorite" size={15} color={a.text} />
            <AppText variant="caption" style={{ fontWeight: "700", color: a.text }}>
              {compact(c.supporterCount)} {c.supporterCount === 1 ? "supporter" : "supporters"}
            </AppText>
          </View>
          {linked.length ? (
            <AppText variant="caption" tone="muted">
              {linked.join(" · ")}
            </AppText>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
