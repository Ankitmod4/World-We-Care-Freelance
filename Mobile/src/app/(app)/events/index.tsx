import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CategoryChips, useEventCategories, useEvents } from "@/features/content";
import { CountryFilter } from "@/features/content/components/CountryFilter";
import { EventCard } from "@/features/content/components/EventCard";
import { zonedMonth } from "@/features/content/components/EventZone";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, GroupHeading, LoadingView, PageList, SearchField, SegmentedControl } from "@/ui";
import type { Content } from "@/types/api-types";

type Tab = "upcoming" | "past";
type Row = { kind: "month"; key: string; label: string; count: number } | { kind: "event"; key: string; event: Content.EventCard };

/** Debounced copy of a value. */
function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setV(value), ms);
    return () => clearTimeout(timer);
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
  const t = useT();
  const a = useArea("events");
  const [tab, setTab] = useState<Tab>("upcoming");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const [search, setSearch] = useState("");
  const [countryId, setCountryId] = useCountryFilter();
  const q = useDebounced(search.trim());
  const cats = useEventCategories(countryId);
  const list = useEvents({ category, q, past: tab === "past", countryId });
  const rows = useMemo(() => withMonths(list.events), [list.events]);
  const filtered = !!category || !!q || !!countryId;

  const clear = () => {
    setCategory("");
    setSearch("");
    setCountryId("");
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl<Tab>
        options={[
          { value: "upcoming", label: t("mobile.events.tabUpcoming", "🗓️ Upcoming") },
          { value: "past", label: t("mobile.events.tabPast", "🕰️ Past") },
        ]}
        value={tab}
        onChange={setTab}
        color={a.strong}
        accessibilityLabel={t("mobile.events.tabsA11y", "Which events to show")}
      />
      <SearchField
        value={search}
        onChangeText={setSearch}
        label={t("mobile.events.searchLabel", "Search events")}
        placeholder={t("mobile.events.searchPlaceholder", "Search by title, summary or city")}
        returnKeyType="search"
      />
      <CountryFilter value={countryId} onChange={setCountryId} />
      <CategoryChips
        options={(cats.data ?? []).map((c) => ({ slug: c.slug, name: c.name, emoji: c.emoji, count: tab === "upcoming" ? c.upcomingCount : undefined }))}
        value={category}
        onChange={setCategory}
        palette={a}
        emptyLabel={t("mobile.events.nothingYet", "Nothing yet")}
      />
    </View>
  );

  const intro = (
    <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
      <Button
        title={t("mobile.events.myEventsButton", "🎟️ My events")}
        variant="tonal"
        size="sm"
        color={a.color}
        textColor={a.text}
        onPress={() => router.push("/events/mine")}
        accessibilityLabel={t("mobile.events.myEventsA11y", "My events: the ones you host and the ones you're going to")}
      />
      {list.total ? (
        <AppText variant="caption" tone="muted" style={{ flex: 1, textAlign: "right" }}>
          {tab === "past" ? t("mobile.events.countPast", "{count} past", { count: t.number(list.total) }) : t("mobile.events.countUpcoming", "{count} coming up", { count: t.number(list.total) })}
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
      title={q ? t("mobile.events.nothingFor", "Nothing for “{q}”", { q }) : category ? t("mobile.events.emptyCategory", "Nothing in this category yet") : t("mobile.events.emptyCountry", "Nothing in this country yet")}
      message={tab === "upcoming" ? t("mobile.events.emptyFilteredUpcoming", "Try another search or category — or host one yourself.") : t("mobile.events.emptyFilteredPast", "No past events match these filters.")}
      color={a.color}
      actionLabel={t("mobile.events.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : tab === "upcoming" ? (
    <EmptyState
      emoji="📅"
      title={t("mobile.events.emptyUpcomingTitle", "No events coming up")}
      message={t("mobile.events.emptyUpcomingMessage", "Be the first to bring people together.")}
      color={a.color}
      actionLabel={t("mobile.events.hostAnEvent", "Host an event")}
      onAction={() => router.push("/events/new")}
    />
  ) : (
    <EmptyState
      emoji="🕰️"
      title={t("mobile.events.emptyPastTitle", "No past events yet")}
      message={t("mobile.events.emptyPastMessage", "Once events have happened, you'll find them here.")}
      color={a.color}
      actionLabel={t("mobile.events.seeUpcoming", "See what's coming up")}
      onAction={() => setTab("upcoming")}
    />
  );

  return (
    <PageList<Row>
      area="events"
      title={t("mobile.events.title", "Events 📅")}
      subtitle={t("mobile.events.subtitle", "Meetups, clean-ups and gatherings near you and online.")}
      action={{ label: t("mobile.events.host", "Host"), icon: "add", onPress: () => router.push("/events/new") }}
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
