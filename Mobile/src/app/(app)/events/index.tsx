import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryChips, useEventCategories, useEvents } from "@/features/content";
import { EventCard } from "@/features/content/components/EventCard";
import { zonedMonth } from "@/features/content/components/EventZone";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, LoadingView, PageList, SearchField, SegmentedControl } from "@/ui";
import type { Content } from "@/types/api-types";

type Tab = "upcoming" | "past";
type Row = { kind: "month"; key: string; label: string; count: number } | { kind: "event"; key: string; event: Content.EventCard };

/** Debounced copy of a value. */
function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Events in list order with a month heading before each new month (in each event's zone). */
function withMonths(events: Content.EventCard[]): Row[] {
  const rows: Row[] = [];
  const counts = new Map<string, number>();
  const months = events.map((e) => zonedMonth(e.startsAt, e.timezone));
  months.forEach((m) => counts.set(m.key, (counts.get(m.key) ?? 0) + 1));
  let last = "";
  events.forEach((e, i) => {
    const m = months[i];
    if (!m) return;
    if (m.key !== last) {
      rows.push({ kind: "month", key: `m-${m.key}-${i}`, label: m.label, count: counts.get(m.key) ?? 0 });
      last = m.key;
    }
    rows.push({ kind: "event", key: e.id, event: e });
  });
  return rows;
}

export default function EventsCalendar() {
  const { spacing } = useTheme();
  const a = useArea("events");
  const [tab, setTab] = useState<Tab>("upcoming");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const cats = useEventCategories();
  const list = useEvents({ category, q, past: tab === "past", countryId: "" });
  const rows = useMemo(() => withMonths(list.events), [list.events]);
  const filtered = !!category || !!q;

  const clear = () => {
    setCategory("");
    setSearch("");
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl<Tab>
        options={[
          { value: "upcoming", label: "🗓️ Upcoming" },
          { value: "past", label: "🕰️ Past" },
        ]}
        value={tab}
        onChange={setTab}
        color={a.strong}
        accessibilityLabel="Which events to show"
      />
      <SearchField value={search} onChangeText={setSearch} label="Search events" placeholder="Search by title, summary or city" returnKeyType="search" />
      <CategoryChips
        options={(cats.data ?? []).map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: tab === "upcoming" ? c.upcomingCount : undefined }))}
        value={category}
        onChange={setCategory}
        palette={a}
      />
    </View>
  );

  const intro = (
    <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
      <Button title="🎟️ My events" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push("/events/mine")} accessibilityLabel="My events: the ones you host and the ones you're going to" />
      {list.total ? (
        <AppText variant="caption" tone="muted" style={{ flex: 1, textAlign: "right" }}>
          {list.total} {tab === "past" ? "past" : "coming up"}
        </AppText>
      ) : null}
    </View>
  );

  const empty = list.isPending ? (
    <LoadingView />
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={q ? `Nothing for “${q}”` : "Nothing in this category yet"}
      message={tab === "upcoming" ? "Try another search or category — or host one yourself." : "No past events match these filters."}
      color={a.color}
      actionLabel="Clear filters"
      onAction={clear}
    />
  ) : tab === "upcoming" ? (
    <EmptyState emoji="📅" title="No events coming up" message="Be the first to bring people together." color={a.color} actionLabel="Host an event" onAction={() => router.push("/events/new")} />
  ) : (
    <EmptyState emoji="🕰️" title="No past events yet" message="Once events have happened, you'll find them here." color={a.color} actionLabel="See what's coming up" onAction={() => setTab("upcoming")} />
  );

  return (
    <PageList<Row>
      area="events"
      title="Events 📅"
      subtitle="Meetups, clean-ups and gatherings near you and online."
      action={{ label: "Host", icon: "add", onPress: () => router.push("/events/new") }}
      controls={controls}
      intro={intro}
      data={list.isError && !list.data ? [] : rows}
      keyExtractor={(r) => r.key}
      renderItem={({ item }) =>
        item.kind === "month" ? (
          <View style={{ paddingTop: spacing.sm }}>
            <GroupHeading label={item.label} count={item.count} color={a.text} />
          </View>
        ) : (
          <EventCard event={item.event} onPress={() => router.push(`/events/${item.event.slug}`)} />
        )
      }
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={empty}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void cats.refetch();
      }}
    />
  );
}
