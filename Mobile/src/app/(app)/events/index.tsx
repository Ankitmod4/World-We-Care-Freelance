import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCountries } from "@/features/auth";
import { useEventCategories, useEvents } from "@/features/content";
import { CountryFilter } from "@/features/content/components/CountryFilter";
import { EventCard } from "@/features/content/components/EventCard";
import { zonedMonth } from "@/features/content/components/EventZone";
import { ChipRow } from "@/features/money/components/CauseKit";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, GroupHeading, IconButton, LoadingMore, PageList, SearchField, SkeletonCard } from "@/ui";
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
      const thisYear = m.key.startsWith(`${new Date().getFullYear()}-`);
      rows.push({ kind: "month", key: `m-${m.key}-${i}`, label: thisYear ? m.label.replace(/\s*\d{4}\s*/, " ").trim() : m.label, count: counts.get(m.key) ?? 0 });
      last = m.key;
    }
    rows.push({ kind: "event", key: e.id, event: e });
  });
  return rows;
}

export default function EventsCalendar() {
  const { spacing } = useTheme();
  const t = useT();
  const [tab, setTab] = useState<Tab>("upcoming");
  // Opened from a website category link (/<area>/category/<slug>) → preselect it.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState(linkedCategory ?? "");
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [countryId, setCountryId] = useCountryFilter();
  const countries = useCountries();
  const q = useDebounced(search.trim());
  const cats = useEventCategories(countryId);
  const list = useEvents({ category, q, past: tab === "past", countryId });
  const rows = useMemo(() => withMonths(list.events), [list.events]);
  const filtered = !!category || !!q || !!countryId;
  const countryName = countries.data?.find((c) => c.id === countryId)?.name;

  const clear = () => {
    setCategory("");
    setSearch("");
    setCountryId("");
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <ChipRow accessibilityLabel={t("mobile.events.tabsA11y", "Which events to show")}>
        <Chip label={t("mobile.events.tabUpcoming", "Upcoming")} active={tab === "upcoming"} onPress={() => setTab("upcoming")} />
        <Chip label={t("mobile.events.tabPast", "Past")} active={tab === "past"} onPress={() => setTab("past")} />
        <Chip label={t("mobile.events.myEventsButton", "My events")} onPress={() => router.push("/events/mine")} />
      </ChipRow>
      {searching ? (
        <SearchField
          value={search}
          onChangeText={setSearch}
          label={t("mobile.events.searchLabel", "Search events")}
          placeholder={t("mobile.events.searchPlaceholder", "Search by title or city")}
          returnKeyType="search"
          autoFocus
        />
      ) : null}
      {list.events.length || category || q ? (
        <ChipRow accessibilityLabel={t("mobile.events.filtersA11y", "Filter events")}>
          <Chip label={t("mobile.events.all", "All")} active={!category} onPress={() => setCategory("")} />
          <CountryFilter value={countryId} onChange={setCountryId} />
          {(cats.data ?? [])
            .filter((c) => tab === "past" || c.upcomingCount > 0 || c.slug === category)
            .map((c) => (
              <Chip key={c.slug} label={c.name} active={category === c.slug} onPress={() => setCategory(category === c.slug ? "" : c.slug)} />
            ))}
        </ChipRow>
      ) : null}
    </View>
  );

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard artHeight={0} />
      <SkeletonCard artHeight={0} />
    </View>
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : tab === "upcoming" && !q && !category ? (
    <EmptyState
      emoji="📅"
      title={countryName ? t("mobile.events.emptyInCountry", "Nothing planned in {country} yet", { country: countryName }) : t("mobile.events.emptyUpcomingTitle", "Nothing planned yet")}
      message={t("mobile.events.emptyUpcomingMessage", "Be the first: a walk, a clean-up, a coffee.")}
      actionLabel={t("mobile.events.hostAnEvent", "Host an event")}
      onAction={() => router.push("/events/new")}
      secondaryLabel={countryId ? t("mobile.events.seeEverywhere", "See events everywhere") : undefined}
      onSecondary={countryId ? () => setCountryId("") : undefined}
    />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={q ? t("mobile.events.nothingFor", "Nothing for “{q}”", { q }) : category ? t("mobile.events.emptyCategory", "Nothing in this category yet") : t("mobile.events.emptyCountry", "Nothing in this country yet")}
      message={tab === "upcoming" ? t("mobile.events.emptyFilteredUpcoming", "Try another search or category — or host one yourself.") : t("mobile.events.emptyFilteredPast", "No past events match these filters.")}
      actionLabel={t("mobile.events.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : (
    <EmptyState
      emoji="🕰️"
      title={t("mobile.events.emptyPastTitle", "No past events yet")}
      message={t("mobile.events.emptyPastMessage", "Once events have happened, you'll find them here.")}
      actionLabel={t("mobile.events.seeUpcoming", "See what's coming up")}
      onAction={() => setTab("upcoming")}
    />
  );

  return (
    <PageList<Row>
      area="events"
      title={t("mobile.events.title", "Events")}
      right={
        <IconButton
          icon={searching ? "close" : "search"}
          label={searching ? t("mobile.events.closeSearch", "Close search") : t("mobile.events.searchLabel", "Search events")}
          tone="glass"
          onPress={() => {
            if (searching) setSearch("");
            setSearching(!searching);
          }}
        />
      }
      action={{ label: t("mobile.events.hostAnEvent", "Host an event"), icon: "add", onPress: () => router.push("/events/new") }}
      controls={controls}
      data={list.isError && !list.data ? [] : rows}
      keyExtractor={(r) => r.key}
      renderItem={({ item }) =>
        item.kind === "month" ? (
          <GroupHeading label={item.label} />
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
      ListFooterComponent={list.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void cats.refetch();
      }}
    />
  );
}
