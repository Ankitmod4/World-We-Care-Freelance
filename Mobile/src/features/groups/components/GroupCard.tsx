/**
 * Group card for lists: cover with its category, name, tagline and
 * "1.2k members · 2 missions on". A pill says when you're in it, or when
 * your own group is still in review.
 */
import { Pressable, View } from "react-native";
import { compact } from "@/features/content";
import { PhotoHero } from "@/features/money/components/CauseKit";
import { getT, useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Card, StatusPill } from "@/ui";
import type { Groups as G } from "@/types/api-types";

/** Pill for a group that isn't live yet; null once approved. */
export function groupStatusMeta(status: G.GroupStatus): { label: string; color: string } | null {
  const t = getT();
  switch (status) {
    case "PENDING":
      return { label: t("mobile.groups.statusPending", "In review"), color: statusColors.warning };
    case "REJECTED":
      return { label: t("mobile.groups.statusRejected", "Not approved"), color: statusColors.danger };
    case "REMOVED":
      return { label: t("mobile.groups.statusRemoved", "Removed"), color: statusColors.neutral };
    default:
      return null;
  }
}

/** "1.2k members · 2 missions on". */
export function groupMeta(g: Pick<G.GroupCard, "memberCount" | "liveMissions">): string {
  const t = getT();
  const members = t.plural("mobile.groups.membersCount", g.memberCount, { one: "{count} member", other: "{count} members" }, { count: compact(g.memberCount) });
  const missions = g.liveMissions
    ? t.plural("mobile.groups.missionsOn", g.liveMissions, { one: "{count} mission on", other: "{count} missions on" })
    : null;
  return [members, missions].filter(Boolean).join(" · ");
}

export interface GroupCardProps {
  group: G.GroupCard;
  onPress?: () => void;
}

export function GroupCard({ group: g, onPress }: GroupCardProps) {
  const { spacing } = useTheme();
  const t = useT();
  const status = groupStatusMeta(g.status);
  const meta = groupMeta(g);
  const joined = g.myRole && g.status === "APPROVED";
  const spoken = [g.name, g.category?.name, g.tagline, meta, joined ? t("mobile.groups.youreIn", "You're a member") : null, status?.label].filter(Boolean).join(". ");

  return (
    <Card padding={spacing.md + 2} style={{ gap: spacing.md }}>
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={spoken} style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.85 : 1 })}>
        <PhotoHero uri={g.coverUrl} fallbackId={g.id} label={g.category?.name} aspectRatio={2.6} radius={16} alt={g.name} thumb />
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText style={{ flex: 1, fontSize: 17, lineHeight: 23, fontWeight: "700" }} numberOfLines={2}>
              {g.name}
            </AppText>
            {status ? <StatusPill label={status.label} color={status.color} /> : joined ? <StatusPill label={t("mobile.groups.joinedPill", "Joined")} color={statusColors.success} /> : null}
          </View>
          {g.tagline ? (
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }} numberOfLines={2}>
              {g.tagline}
            </AppText>
          ) : null}
          <AppText variant="caption" style={{ fontSize: 13, lineHeight: 18, fontWeight: "600" }}>
            {meta}
          </AppText>
        </View>
      </Pressable>
    </Card>
  );
}
