import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMyEvents } from "@/features/content";
import { EventCard, EventRow } from "@/features/content/components/EventCard";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, LoadingView, PageList, SegmentedControl, StatusPill } from "@/ui";
import type { Content } from "@/types/api-types";

type Tab = "hosting" | "going";

const STATUS: Record<Content.EventStatus, { label: string; color: string; hint: string }> = {
  PENDING: { label: "In review", color: statusColors.warning, hint: "A moderator will look at it soon — we'll notify you." },
  APPROVED: { label: "Live", color: statusColors.success, hint: "It's on the calendar 🎉" },
  REJECTED: { label: "Not approved", color: statusColors.danger, hint: "It wasn't approved." },
  CANCELLED: { label: "Cancelled", color: statusColors.neutral, hint: "This event was cancelled." },
};

function HostedRow({ event }: { event: Content.MyHostedEvent }) {
  const { spacing, radius } = useTheme();
  const s = STATUS[event.status];
  const viewable = event.status === "APPROVED" || event.status === "CANCELLED";
  const note = event.status === "REJECTED" && event.rejectionReason ? `Reason: ${event.rejectionReason}` : s.hint;
  return (
    <EventRow
      event={event}
      onPress={viewable ? () => router.push(`/events/${event.slug}`) : undefined}
      pills={<StatusPill label={s.label} color={s.color} />}
      footer={
        <View style={{ padding: spacing.sm, borderRadius: radius.md, backgroundColor: alpha(s.color, "14") }}>
          <AppText variant="caption" tone="muted" style={event.status === "REJECTED" ? { color: s.color, fontWeight: "600" } : undefined}>
            {note}
          </AppText>
        </View>
      }
    />
  );
}

type Row = { kind: "hosted"; event: Content.MyHostedEvent } | { kind: "going"; event: Content.EventCard };

export default function MyEvents() {
  const { spacing } = useTheme();
  const a = useArea("events");
  const [tab, setTab] = useState<Tab>("hosting");
  const mine = useMyEvents();
  const hosted = mine.data?.hosted ?? [];
  const going = mine.data?.going ?? [];
  const rows: Row[] = tab === "hosting" ? hosted.map((event) => ({ kind: "hosted", event })) : going.map((event) => ({ kind: "going", event }));

  const empty = mine.isPending ? (
    <LoadingView />
  ) : mine.isError ? (
    <ErrorView error={mine.error} onRetry={() => void mine.refetch()} />
  ) : tab === "hosting" ? (
    <EmptyState emoji="🎪" title="You haven't hosted yet" message="Gather people for a clean-up, a meetup or a fundraiser — we'll review it quickly." color={a.color} actionLabel="Host an event" onAction={() => router.push("/events/new")} />
  ) : (
    <EmptyState emoji="🎟️" title="No plans yet" message="RSVP to an event and it'll show up here." color={a.color} actionLabel="Browse events" onAction={() => router.push("/events")} />
  );

  return (
    <PageList<Row>
      area="events"
      title="My events 🎟️"
      subtitle="What you're hosting and where you're going."
      back
      action={{ label: "Host", icon: "add", onPress: () => router.push("/events/new") }}
      controls={
        <SegmentedControl<Tab>
          options={[
            { value: "hosting", label: "Hosting", count: mine.data ? hosted.length : undefined },
            { value: "going", label: "Going", count: mine.data ? going.length : undefined },
          ]}
          value={tab}
          onChange={setTab}
          color={a.strong}
          accessibilityLabel="Which events to show"
        />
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
