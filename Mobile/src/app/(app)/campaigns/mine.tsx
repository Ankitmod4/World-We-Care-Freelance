import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Cover, useMyCampaigns } from "@/features/content";
import { CampaignCard, campaignStatusMeta } from "@/features/content/components/CampaignCard";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, LoadingView, PageList, SegmentedControl, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";

type Tab = "submitted" | "supporting";

/** The detail endpoint serves PUBLISHED campaigns and the submitter's own PENDING / REJECTED ones. */
const viewable = (s: C.CampaignStatus) => s === "PUBLISHED" || s === "PENDING" || s === "REJECTED";

function SubmissionCard({ campaign: c }: { campaign: C.MySubmittedCampaign }) {
  const { spacing } = useTheme();
  const a = useArea("campaigns");
  const status = campaignStatusMeta(c.status);
  const open = viewable(c.status);
  return (
    <Card
      onPress={open ? () => router.push(`/campaigns/${c.slug}`) : undefined}
      color={a.color}
      accessibilityLabel={`${c.title}. ${status.label}${c.reviewNote ? `. Note: ${c.reviewNote}` : ""}`}
    >
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Cover uri={c.coverUrl} emoji={c.category?.emoji ?? a.emoji} palette={{ color: a.color, deep: a.deep }} size={76} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={{ flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" }}>
            <StatusPill label={status.label} color={status.color} />
            {c.category ? <StatusPill label={`${c.category.emoji ? `${c.category.emoji} ` : ""}${c.category.name}`} color={a.strong} /> : null}
          </View>
          <AppText variant="cardTitle" numberOfLines={2}>
            {c.title}
          </AppText>
          <AppText variant="caption" tone="muted">
            Sent {timeAgo(c.createdAt)}
          </AppText>
        </View>
      </View>
      {c.reviewNote ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: c.status === "REJECTED" ? statusColors.danger : a.color, paddingLeft: spacing.sm }}>
          <AppText variant="caption" tone="muted">
            {c.status === "REJECTED" ? "Reason: " : "Note: "}
            {c.reviewNote}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

export default function MyCampaignsScreen() {
  const { spacing } = useTheme();
  const a = useArea("campaigns");
  const [tab, setTab] = useState<Tab>("submitted");
  const q = useMyCampaigns();

  const controls = (
    <SegmentedControl<Tab>
      options={[
        { value: "submitted", label: "Submitted", count: q.data?.submitted.length },
        { value: "supporting", label: "Supporting", count: q.data?.supported.length },
      ]}
      value={tab}
      onChange={setTab}
      color={a.strong}
      accessibilityLabel="What to show"
    />
  );

  const empty = q.isPending ? (
    <LoadingView />
  ) : q.isError ? (
    <ErrorView error={q.error} onRetry={() => void q.refetch()} />
  ) : tab === "submitted" ? (
    <EmptyState
      emoji="📣"
      title="Nothing submitted yet"
      message="Pitch a cause and our team will help it launch."
      color={a.color}
      actionLabel="Start a campaign"
      onAction={() => router.push("/campaigns/new")}
    />
  ) : (
    <EmptyState
      emoji="🤝"
      title="You're not supporting any campaigns yet"
      message="Tap “I support this” on a campaign to follow it here."
      color={a.color}
      actionLabel="Browse campaigns"
      onAction={() => router.push("/campaigns")}
    />
  );

  const common = {
    area: "campaigns" as const,
    title: "My campaigns 🗂️",
    subtitle: "What you've pitched and what you're backing.",
    back: true,
    action: { label: "Start", icon: "add" as const, onPress: () => router.push("/campaigns/new") },
    controls,
    ItemSeparatorComponent: () => <View style={{ height: spacing.md }} />,
    ListEmptyComponent: empty,
    refreshing: q.isRefetching,
    onRefresh: () => void q.refetch(),
  };

  if (tab === "supporting") {
    return (
      <PageList
        {...common}
        data={q.data?.supported ?? []}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <CampaignCard campaign={item} onPress={() => router.push(`/campaigns/${item.slug}`)} />}
      />
    );
  }
  return <PageList {...common} data={q.data?.submitted ?? []} keyExtractor={(c) => c.id} renderItem={({ item }) => <SubmissionCard campaign={item} />} />;
}
