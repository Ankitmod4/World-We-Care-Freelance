/**
 * Campaign card for lists (browse, mine, Discover) plus the shared status
 * helper used by the campaign screens.
 */
import { useCallback } from "react";
import { Pressable, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { PhotoHero } from "@/features/money/components/CauseKit";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Card, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { campaignsApi } from "../api";
import { compact, daysLeft } from "../format";
import { contentKeys, useOptimisticToggle } from "../hooks";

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

/** "82 supporters · 18 days left" (or "· ended"). */
export function campaignMeta(c: Pick<C.CampaignCard, "endsAt" | "finished">, supporters: number): string {
  const t = getT();
  const people = t.plural("mobile.campaigns.supportersCount", supporters, { one: "{count} supporter", other: "{count} supporters" }, { count: compact(supporters) });
  const d = daysLeft(c.endsAt);
  const when = c.finished
    ? t("mobile.campaigns.ended", "ended")
    : d === null
      ? null
      : d <= 0
        ? t("mobile.campaigns.lastDay", "last day")
        : t.plural("mobile.campaigns.daysLeft", d, { one: "{count} day left", other: "{count} days left" });
  return [people, when].filter(Boolean).join(" · ");
}

export interface CampaignCardProps {
  campaign: C.CampaignCard;
  onPress?: () => void;
  /** Show the optimistic Support toggle on the card (published campaigns only). */
  showSupport?: boolean;
}

/** Glass card: photo, gold category label, title, "82 supporters · 18 days left". */
export function CampaignCard({ campaign: c, onPress, showSupport }: CampaignCardProps) {
  const { spacing, gold, typography } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const send = useCallback(async (want: boolean) => {
    const r = await campaignsApi.support(c.id, want);
    return { on: r.supporting, count: r.supporterCount };
  }, [c.id]);
  // Refresh "My campaigns → Supporting" and the detail page; the list keeps the card's own state.
  const settled = useCallback(() => {
    void qc.invalidateQueries({ queryKey: contentKeys.campaigns.mine });
    void qc.invalidateQueries({ queryKey: contentKeys.campaigns.detail(c.slug) });
  }, [qc, c.slug]);
  const support = useOptimisticToggle({ on: c.supporting, count: c.supporterCount }, send, settled);
  const canSupport = !!showSupport && c.status === "PUBLISHED";
  const showStatus = c.finished || c.status !== "PUBLISHED";
  const status = campaignStatusMeta(c.status, c.finished);
  const meta = campaignMeta(c, support.count);
  const spoken = [
    c.title,
    c.category?.name,
    meta,
    support.on ? t("mobile.campaigns.youSupportA11y", "You support this") : null,
    showStatus ? status.label : null,
  ]
    .filter(Boolean)
    .join(". ");

  const body = (
    <View style={{ gap: spacing.md }}>
      <PhotoHero uri={c.coverUrl} fallbackId={c.id} aspectRatio={3.25} radius={16} alt={c.title} thumb />
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
          {c.category ? <AppText style={[typography.group, { fontSize: 11.5, color: gold, textTransform: "uppercase" }]}>{c.category.name}</AppText> : null}
          {showStatus ? <StatusPill label={status.label} color={status.color} /> : null}
          {support.on ? <StatusPill label={t("mobile.campaigns.supportingPill", "Supporting")} color={statusColors.success} /> : null}
        </View>
        <AppText style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600" }}>{c.title}</AppText>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
          {meta}
        </AppText>
      </View>
    </View>
  );

  // The Support button can't live inside the card's own button (nested buttons are
  // invalid on web and confuse screen readers), so the card body is its own pressable.
  if (canSupport)
    return (
      <Card padding={spacing.md + 2} style={{ gap: spacing.md }}>
        <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={spoken} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
          {body}
        </Pressable>
        <View style={{ alignItems: "flex-start" }}>
          <Button
            title={support.on ? t("mobile.campaigns.supportingPill", "Supporting") : t("mobile.campaigns.support", "Support")}
            icon={support.on ? "favorite" : "favorite-border"}
            size="sm"
            variant="tonal"
            onPress={() => void support.toggle()}
            accessibilityLabel={support.on ? t("mobile.campaigns.supportingCardA11y", "Supporting {title}. Tap to stop supporting", { title: c.title }) : t("mobile.campaigns.supportCardA11y", "Support {title}", { title: c.title })}
            accessibilityState={{ selected: support.on, busy: support.pending }}
          />
        </View>
      </Card>
    );

  return (
    <Card onPress={onPress} padding={spacing.md + 2} accessibilityLabel={spoken}>
      {body}
    </Card>
  );
}
