import { useMemo, useState } from "react";
import { Pressable, Share, View } from "react-native";
import { router } from "expo-router";
import { env } from "@/config/env";
import { useMyCampaigns } from "@/features/content";
import { CampaignCard, campaignStatusMeta } from "@/features/content/components/CampaignCard";
import { ChipRow } from "@/features/money/components/CauseKit";
import { editHref } from "@/features/submissions";
import { getT, useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, PageList, SkeletonCard, StatusPill } from "@/ui";
import type { Content as C } from "@/types/api-types";

type Filter = "all" | "waiting" | "live" | "rejected" | "supporting";

/** The detail endpoint serves PUBLISHED campaigns and the submitter's own PENDING / REJECTED ones. */
const viewable = (s: C.CampaignStatus) => s === "PUBLISHED" || s === "PENDING" || s === "REJECTED";

const matches: Record<Exclude<Filter, "supporting">, (c: C.MySubmittedCampaign) => boolean> = {
  all: () => true,
  waiting: (c) => c.status === "PENDING",
  live: (c) => c.status === "PUBLISHED",
  rejected: (c) => c.status === "REJECTED",
};

/** The pill on "My campaigns": "Approved · live", "Waiting for review", "Not approved"… */
function ownerStatus(status: C.CampaignStatus): { label: string; color: string } {
  const t = getT();
  if (status === "PUBLISHED") return { label: t("mobile.campaigns.ownerLive", "Approved · live"), color: statusColors.success };
  if (status === "PENDING") return { label: t("mobile.campaigns.ownerWaiting", "Waiting for review"), color: statusColors.warning };
  return campaignStatusMeta(status);
}

function shareCampaign(c: C.MySubmittedCampaign) {
  const url = `${env.apiUrl}/campaigns/${c.slug}`;
  const t = getT();
  void Share.share({ title: c.title, message: t("mobile.campaigns.shareMessage", "Support \"{title}\" — {url}", { title: c.title, url }), url }).catch(() => undefined);
}

function SubmissionCard({ campaign: c }: { campaign: C.MySubmittedCampaign }) {
  const { spacing } = useTheme();
  const t = useT();
  const status = ownerStatus(c.status);
  const open = viewable(c.status);
  const note = c.reviewNote
    ? c.status === "REJECTED"
      ? t("mobile.campaigns.reason", "Reason: {note}", { note: c.reviewNote })
      : t("mobile.campaigns.note", "Note: {note}", { note: c.reviewNote })
    : null;
  const meta = [c.category?.name, t("mobile.campaigns.sentAgo", "Sent {time}", { time: timeAgo(c.createdAt) })].filter(Boolean).join(" · ");
  const action =
    c.status === "PUBLISHED" ? (
      <Button title={t("mobile.campaigns.shareThis", "Share this campaign")} icon="ios-share" variant="secondary" style={{ minHeight: 42, borderRadius: 14 }} onPress={() => shareCampaign(c)} />
    ) : c.status === "PENDING" || c.status === "REJECTED" ? (
      <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="secondary" style={{ minHeight: 42, borderRadius: 14 }} onPress={() => router.push(editHref("campaign", c.id))} />
    ) : null;

  return (
    <Card padding={spacing.lg} style={{ gap: spacing.md }}>
      <Pressable
        onPress={open ? () => router.push(`/campaigns/${c.slug}`) : undefined}
        disabled={!open}
        accessibilityRole={open ? "button" : "text"}
        accessibilityLabel={[c.title, status.label, meta, note].filter(Boolean).join(". ")}
        style={({ pressed }) => ({ gap: spacing.sm, opacity: pressed ? 0.8 : 1 })}
      >
        <StatusPill label={status.label} color={status.color} />
        <View style={{ gap: spacing.xxs }}>
          <AppText style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "600" }}>{c.title}</AppText>
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
            {meta}
          </AppText>
        </View>
        {note ? (
          <AppText variant="caption" style={{ color: c.status === "REJECTED" ? statusColors.danger : undefined }} tone={c.status === "REJECTED" ? undefined : "muted"}>
            {note}
          </AppText>
        ) : null}
      </Pressable>
      {action}
    </Card>
  );
}

export default function MyCampaignsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const [filter, setFilter] = useState<Filter>("all");
  const q = useMyCampaigns();
  const submitted = useMemo(() => q.data?.submitted ?? [], [q.data]);
  const supported = q.data?.supported ?? [];
  const shown = useMemo(() => (filter === "supporting" ? [] : submitted.filter(matches[filter])), [submitted, filter]);

  const chips: { value: Filter; label: string; count?: number }[] = [
    { value: "all", label: t("mobile.campaigns.scopeAll", "All") },
    { value: "waiting", label: t("mobile.campaigns.filterWaiting", "Waiting") },
    { value: "live", label: t("mobile.campaigns.statusLive", "Live") },
    { value: "rejected", label: t("mobile.campaigns.statusRejected", "Not approved") },
    { value: "supporting", label: t("mobile.campaigns.tabSupporting", "Supporting"), count: supported.length || undefined },
  ];
  const controls = (
    <ChipRow accessibilityLabel={t("mobile.campaigns.tabsA11y", "What to show")}>
      {chips.map((c) => (
        <Chip key={c.value} label={c.label} count={c.count} active={filter === c.value} onPress={() => setFilter(c.value)} />
      ))}
    </ChipRow>
  );

  const empty = q.isPending ? (
    <SkeletonCard />
  ) : q.isError ? (
    <ErrorView error={q.error} onRetry={() => void q.refetch()} />
  ) : filter === "supporting" ? (
    <EmptyState
      emoji="🤝"
      title={t("mobile.campaigns.supportingEmptyTitle", "You're not supporting any campaigns yet")}
      message={t("mobile.campaigns.supportingEmptyMessage", "Tap “I support this” on a campaign to follow it here.")}
      actionLabel={t("mobile.campaigns.browse", "Browse campaigns")}
      onAction={() => router.push("/campaigns")}
    />
  ) : submitted.length ? (
    <EmptyState
      emoji="🔍"
      title={t("mobile.campaigns.mineFilterEmpty", "Nothing here")}
      message={t("mobile.campaigns.mineFilterEmptyMessage", "None of your campaigns are in this state right now.")}
      actionLabel={t("mobile.campaigns.showAll", "Show all")}
      onAction={() => setFilter("all")}
    />
  ) : (
    <EmptyState
      emoji="📣"
      title={t("mobile.campaigns.submittedEmptyTitle", "Nothing submitted yet")}
      message={t("mobile.campaigns.submittedEmptyMessage", "Pitch a cause and our team will help it launch.")}
      actionLabel={t("mobile.campaigns.submitCampaign", "Submit a campaign")}
      onAction={() => router.push("/campaigns/new")}
    />
  );

  const common = {
    area: "campaigns" as const,
    title: t("mobile.campaigns.mineTitle", "My campaigns"),
    back: true,
    action: { label: t("mobile.campaigns.submitCampaign", "Submit a campaign"), icon: "add" as const, onPress: () => router.push("/campaigns/new") },
    controls,
    ItemSeparatorComponent: () => <View style={{ height: spacing.md }} />,
    ListEmptyComponent: empty,
    refreshing: q.isRefetching,
    onRefresh: () => void q.refetch(),
  };

  if (filter === "supporting") {
    return (
      <PageList
        {...common}
        data={supported}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <CampaignCard campaign={item} showSupport onPress={() => router.push(`/campaigns/${item.slug}`)} />}
      />
    );
  }
  return <PageList {...common} data={shown} keyExtractor={(c) => c.id} renderItem={({ item }) => <SubmissionCard campaign={item} />} />;
}
