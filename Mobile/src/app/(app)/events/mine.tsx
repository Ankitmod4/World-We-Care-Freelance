import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMyEvents } from "@/features/content";
import { EventCard, EventRow } from "@/features/content/components/EventCard";
import { editHref } from "@/features/submissions";
import { msg, useT, type Msg } from "@/lib/i18n";
import { ChipRow } from "@/features/money/components/CauseKit";
import { useStatusColors, useTheme, type statusColors } from "@/theme";
import { AppText, Chip, EmptyState, ErrorView, PageList, SkeletonCard, StatusPill } from "@/ui";
import type { Content } from "@/types/api-types";

type Tab = "hosting" | "going";

const STATUS: Record<Content.EventStatus, { label: Msg; tone: keyof typeof statusColors; hint: Msg }> = {
  PENDING: { label: msg("mobile.events.statusPending", "In review"), tone: "warning", hint: msg("mobile.events.statusPendingHint", "A moderator will look at it soon — we'll notify you. Tap to edit.") },
  APPROVED: { label: msg("mobile.events.statusLive", "Live"), tone: "success", hint: msg("mobile.events.statusLiveHint", "It's on the calendar") },
  REJECTED: { label: msg("mobile.events.statusRejected", "Not approved"), tone: "danger", hint: msg("mobile.events.statusRejectedHint", "It wasn't approved. Tap to change it and send it again.") },
  CANCELLED: { label: msg("mobile.events.cancelled", "Cancelled"), tone: "neutral", hint: msg("mobile.events.statusCancelledHint", "This event was cancelled.") },
};

function HostedRow({ event }: { event: Content.MyHostedEvent }) {
  const t = useT();
  const status = useStatusColors();
  const s = STATUS[event.status];
  const fill = status.fill[s.tone];
  const viewable = event.status === "APPROVED" || event.status === "CANCELLED";
  const note = event.status === "REJECTED" && event.rejectionReason ? t("mobile.events.reason", "Reason: {reason}", { reason: event.rejectionReason }) : t.msg(s.hint);
  return (
    <EventRow
      event={event}
      onPress={() => router.push(viewable ? `/events/${event.slug}` : editHref("event", event.id))}
      pills={<StatusPill label={t.msg(s.label)} color={fill} />}
      footer={
        <AppText variant="caption" tone="muted" style={event.status === "REJECTED" ? { color: status.text[s.tone], fontWeight: "600" } : undefined}>
          {note}
        </AppText>
      }
    />
  );
}

type Row = { kind: "hosted"; event: Content.MyHostedEvent } | { kind: "going"; event: Content.EventCard };

export default function MyEvents() {
  const { spacing } = useTheme();
  const t = useT();
  const [tab, setTab] = useState<Tab>("hosting");
  const mine = useMyEvents();
  const hosted = mine.data?.hosted ?? [];
  const going = mine.data?.going ?? [];
  const rows: Row[] = tab === "hosting" ? hosted.map((event) => ({ kind: "hosted", event })) : going.map((event) => ({ kind: "going", event }));

  const empty = mine.isPending ? (
    <SkeletonCard artHeight={0} />
  ) : mine.isError ? (
    <ErrorView error={mine.error} onRetry={() => void mine.refetch()} />
  ) : tab === "hosting" ? (
    <EmptyState
      emoji="🎪"
      title={t("mobile.events.hostingEmptyTitle", "You haven't hosted yet")}
      message={t("mobile.events.hostingEmptyMessage", "Gather people for a clean-up, a meetup or a fundraiser — we'll review it quickly.")}
      actionLabel={t("mobile.events.hostAnEvent", "Host an event")}
      onAction={() => router.push("/events/new")}
    />
  ) : (
    <EmptyState
      emoji="🎟️"
      title={t("mobile.events.goingEmptyTitle", "No plans yet")}
      message={t("mobile.events.goingEmptyMessage", "RSVP to an event and it'll show up here.")}
      actionLabel={t("mobile.events.browseEvents", "Browse events")}
      onAction={() => router.push("/events")}
    />
  );

  return (
    <PageList<Row>
      area="events"
      title={t("mobile.events.mineTitle", "My events")}
      back
      action={{ label: t("mobile.events.hostAnEvent", "Host an event"), icon: "add", onPress: () => router.push("/events/new") }}
      controls={
        <ChipRow accessibilityLabel={t("mobile.events.tabsA11y", "Which events to show")}>
          <Chip label={t("mobile.events.tabHosting", "Hosting")} count={mine.data ? hosted.length : undefined} active={tab === "hosting"} onPress={() => setTab("hosting")} />
          <Chip label={t("mobile.events.tabGoing", "Going")} count={mine.data ? going.length : undefined} active={tab === "going"} onPress={() => setTab("going")} />
        </ChipRow>
      }
      data={rows}
      keyExtractor={(r) => `${r.kind}-${r.event.id}`}
      renderItem={({ item }) => (item.kind === "hosted" ? <HostedRow event={item.event} /> : <EventCard event={item.event} onPress={() => router.push(`/events/${item.event.slug}`)} />)}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={empty}
      refreshing={mine.isRefetching}
      onRefresh={() => void mine.refetch()}
    />
  );
}
