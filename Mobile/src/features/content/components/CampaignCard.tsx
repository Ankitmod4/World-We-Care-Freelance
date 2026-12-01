/**
 * Campaign card for lists (browse, mine, Discover) plus the shared status
 * helper used by the campaign screens.
 */
import { View } from "react-native";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, Icon, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { Cover } from "./Cover";
import { compact } from "../format";

/** Status pill label and colour for a campaign status. */
export function campaignStatusMeta(status: C.CampaignStatus, finished = false): { label: string; color: string } {
  const t = getT();
  switch (status) {
    case "PENDING":
      return { label: t("mobile.campaigns.statusPending", "In review"), color: statusColors.warning };
    case "REJECTED":
      return { label: t("mobile.campaigns.statusRejected", "Not approved"), color: statusColors.danger };
    case "DRAFT":
      return { label: t("mobile.campaigns.statusDraft", "Draft"), color: statusColors.neutral };
    case "ARCHIVED":
      return { label: t("mobile.campaigns.statusArchived", "Archived"), color: statusColors.neutral };
    default:
      return finished
        ? { label: t("mobile.campaigns.statusFinished", "Finished"), color: statusColors.neutral }
        : { label: t("mobile.campaigns.statusLive", "Live"), color: statusColors.success };
  }
}

export interface CampaignCardProps {
  campaign: C.CampaignCard;
  onPress?: () => void;
}

export function CampaignCard({ campaign: c, onPress }: CampaignCardProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  const emoji = c.emoji ?? c.category?.emoji ?? a.emoji;
  const linked = [
    c._count.articles ? t.plural("mobile.campaigns.articlesCount", c._count.articles, { one: "{count} article", other: "{count} articles" }) : null,
    c._count.events ? t.plural("mobile.campaigns.eventsCount", c._count.events, { one: "{count} event", other: "{count} events" }) : null,
  ].filter((x): x is string => !!x);
  const spoken = [
    c.title,
    t.plural("mobile.campaigns.supportersCount", c.supporterCount, { one: "{count} supporter", other: "{count} supporters" }),
    c.supporting ? t("mobile.campaigns.youSupportA11y", "You support this") : null,
    c.finished ? t("mobile.campaigns.statusFinished", "Finished") : null,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <Card
      onPress={onPress}
      color={a.color}
      padding={0}
      style={{ overflow: "hidden", gap: 0 }}
      accessibilityLabel={spoken}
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
              <StatusPill label={t("mobile.campaigns.supportingPill", "Supporting ✓")} color={a.strong} />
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
              {t.plural("mobile.campaigns.supportersCount", c.supporterCount, { one: "{count} supporter", other: "{count} supporters" }, { count: compact(c.supporterCount) })}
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
