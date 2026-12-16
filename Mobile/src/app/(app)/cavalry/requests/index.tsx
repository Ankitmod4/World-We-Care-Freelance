/**
 * Help requests (Rescue) and incident reports (First Responders), 20 per
 * cursor page: GET /api/user/cavalry/requests.
 * Section switcher; "All", "Mine" and "Volunteering"; active / completed /
 * closed; kind and urgency chips; search; newest, most urgent or near me.
 * `?section=FIRST_RESPONDERS` opens on incidents; `?mine=1` on your own;
 * `?status=completed|closed` on finished ones.
 */
import { useCallback, useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import {
  AID_SORTS,
  AidRequestCard,
  approximateLocation,
  REQUEST_SECTION,
  SECTIONS,
  URGENCIES,
  kindsFor,
  useAidRequests,
  type AidFilters,
} from "@/features/cavalry";
import { useDebounced } from "@/features/places";
import { CountryPicker } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, IconButton, LoadingMore, PageList, SearchField, SegmentedControl, SkeletonCard, usePageGutter } from "@/ui";
import type { Cavalry as Cv, MessagingLive as L } from "@/types/api-types";

type Scope = "all" | "mine" | "volunteering";

/** One sideways-scrolling row of chips. */
function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}
      accessibilityRole="tablist"
      accessibilityLabel={label}
    >
      {children}
    </ScrollView>
  );
}

export default function AidRequestsScreen() {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ section?: string; mine?: string; volunteering?: string; kind?: string; status?: string }>();
  const [section, setSectionState] = useState<L.CavalrySection>(params.section === "FIRST_RESPONDERS" ? "FIRST_RESPONDERS" : "RESCUE");
  const [scope, setScope] = useState<Scope>(params.mine === "1" ? "mine" : params.volunteering === "1" ? "volunteering" : "all");
  const [status, setStatus] = useState<"active" | "completed" | "closed">(params.status === "completed" || params.status === "closed" ? params.status : "active");
  // "Near me": one rounded fix, sent with the list query only (never saved).
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [nearMessage, setNearMessage] = useState<string | null>(null);
  const toggleNear = async () => {
    if (near) {
      setNear(null);
      return;
    }
    setLocating(true);
    setNearMessage(null);
    const fix = await approximateLocation("nearby");
    setLocating(false);
    if (fix.ok) setNear({ lat: fix.lat, lng: fix.lng });
    else setNearMessage(fix.message);
  };
  // From a section page's tile: open on that kind.
  const [kind, setKind] = useState(typeof params.kind === "string" ? params.kind : "");
  const [urgency, setUrgency] = useState<Cv.AidUrgency | "">("");
  const [countryId, setCountryId] = useState("");
  const [sort, setSort] = useState<AidFilters["sort"]>("new");
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const q = useDebounced(search.trim(), 300);

  const words = REQUEST_SECTION[section];
  const kinds = kindsFor(section);
  const filters: AidFilters = { section, status, kind, urgency, countryId, q, sort, mine: scope === "mine", volunteering: scope === "volunteering", near };
  const list = useAidRequests(filters);
  const filtered = !!(kind || urgency || countryId || q || status !== "active" || near);

  const setSection = (s: L.CavalrySection) => {
    setSectionState(s);
    setKind(""); // kinds differ per section
  };

  const clear = () => {
    setKind("");
    setUrgency("");
    setCountryId("");
    setSearch("");
    setStatus("active");
    setNear(null);
  };

  const compose = () => router.push({ pathname: "/cavalry/requests/new", params: { section } } as Href);

  const open = useCallback((item: Cv.AidRequestCard) => router.push({ pathname: "/cavalry/requests/[id]", params: { id: item.id } } as Href), []);

  const controls = searching ? (
    <SearchField
      value={search}
      onChangeText={setSearch}
      label={t("mobile.cavalry.req.searchLabel", "Search requests")}
      placeholder={t("mobile.cavalry.req.searchPlaceholder", "Search titles, descriptions and towns")}
      returnKeyType="search"
      autoFocus={!search}
      maxLength={100}
    />
  ) : undefined;

  const intro = (
    <View style={{ gap: spacing.md, marginTop: searching ? 0 : -spacing.xs }}>
      <SegmentedControl<L.CavalrySection>
        options={(["RESCUE", "FIRST_RESPONDERS"] as const).map((s) => ({ value: s, label: t.msg(SECTIONS[s].title), emoji: SECTIONS[s].emoji }))}
        value={section}
        onChange={setSection}
        color={gold}
        accessibilityLabel={t("mobile.cavalry.req.sectionA11y", "Rescue or first responders")}
      />
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
        {t.msg(words.listSubtitle)}
      </AppText>
      <ChipRow label={t("mobile.cavalry.req.scopeA11y", "Whose requests")}>
        <Chip label={t("mobile.cavalry.req.scopeAll", "All")} active={scope === "all"} onPress={() => setScope("all")} />
        <Chip label={t("mobile.cavalry.req.scopeMine", "Mine")} active={scope === "mine"} onPress={() => setScope(scope === "mine" ? "all" : "mine")} />
        <Chip label={t("mobile.cavalry.req.scopeVolunteering", "Volunteering")} active={scope === "volunteering"} onPress={() => setScope(scope === "volunteering" ? "all" : "volunteering")} />
        <View style={{ width: 1, height: 22, marginHorizontal: spacing.xs, backgroundColor: colors.border }} />
        {scope === "mine" ? null : (
          <>
            <Chip label={t("mobile.cavalry.req.active", "Active")} active={status === "active"} onPress={() => setStatus("active")} />
            <Chip label={t("mobile.cavalry.req.completed", "Completed")} active={status === "completed"} onPress={() => setStatus("completed")} />
            <Chip label={t("mobile.cavalry.req.closed", "Closed")} active={status === "closed"} onPress={() => setStatus("closed")} />
            <View style={{ width: 1, height: 22, marginHorizontal: spacing.xs, backgroundColor: colors.border }} />
          </>
        )}
        {AID_SORTS.map((s) => (
          <Chip
            key={s.value}
            label={t.msg(s.label)}
            active={!near && sort === s.value}
            onPress={() => {
              setNear(null);
              setSort(s.value);
            }}
          />
        ))}
        <Chip
          label={locating ? t("mobile.cavalry.req.locatingNearMe", "Finding you…") : t("mobile.cavalry.req.nearMe", "Near me")}
          emoji="📍"
          active={!!near}
          disabled={locating}
          onPress={() => void toggleNear()}
        />
      </ChipRow>
      {nearMessage && !near ? (
        <AppText variant="caption" tone="muted">
          {nearMessage}
        </AppText>
      ) : null}
      <ChipRow label={t("mobile.cavalry.req.kindsA11y", "Kinds")}>
        <Chip label={t("mobile.cavalry.req.allKinds", "All kinds")} active={!kind} onPress={() => setKind("")} />
        {kinds.map((k) => (
          <Chip key={k.value} label={t.msg(k.label)} emoji={k.emoji} active={kind === k.value} onPress={() => setKind(kind === k.value ? "" : k.value)} />
        ))}
      </ChipRow>
      <ChipRow label={t("mobile.cavalry.req.urgencyA11y", "Urgency")}>
        <Chip label={t("mobile.cavalry.req.anyUrgency", "Any urgency")} active={!urgency} onPress={() => setUrgency("")} />
        {[...URGENCIES].reverse().map((u) => (
          <Chip key={u.value} label={t.msg(u.label)} active={urgency === u.value} onPress={() => setUrgency(urgency === u.value ? "" : u.value)} />
        ))}
      </ChipRow>
      <CountryPicker
        value={countryId}
        onChange={setCountryId}
        renderTrigger={({ open, selected }) => (
          <ChipRow label={t("mobile.cavalry.req.countryA11y", "Country")}>
            <Chip label={t("mobile.cavalry.req.anyCountry", "Any country")} active={!countryId} onPress={() => setCountryId("")} />
            <Chip
              label={selected ? selected.name : t("mobile.cavalry.req.pickCountry", "Pick a country")}
              emoji={selected ? undefined : "📍"}
              active={!!countryId}
              onPress={open}
            />
          </ChipRow>
        )}
      />
      {filtered ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {q ? t("mobile.cavalry.req.resultsFor", "Results for “{q}”", { q }) : t("mobile.cavalry.req.results", "Results")}
          </AppText>
          <Button title={t("mobile.cavalry.req.clear", "Clear")} icon="close" variant="ghost" size="sm" onPress={clear} accessibilityLabel={t("mobile.cavalry.req.clearFilters", "Clear filters")} />
        </View>
      ) : null}
    </View>
  );

  const empty = list.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : near ? (
    <EmptyState
      emoji="📍"
      title={t("mobile.cavalry.req.emptyNearTitle", "Nothing within 100 km")}
      message={t("mobile.cavalry.req.emptyNearMessage", "Only requests that share an approximate location show here.")}
      actionLabel={t("mobile.cavalry.req.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={q ? t("mobile.cavalry.req.noResultsFor", "Nothing for “{q}”", { q }) : t("mobile.cavalry.req.noResults", "Nothing matches")}
      message={t("mobile.cavalry.req.noResultsHint", "Try another kind, urgency or search.")}
      actionLabel={t("mobile.cavalry.req.clearFilters", "Clear filters")}
      onAction={clear}
    />
  ) : scope === "mine" ? (
    <EmptyState
      emoji={words.emoji}
      title={section === "RESCUE" ? t("mobile.cavalry.req.emptyMineRescue", "You haven't asked for help yet") : t("mobile.cavalry.req.emptyMineIncident", "You haven't reported an incident yet")}
      message={t("mobile.cavalry.req.emptyMineMessage", "When you do, you'll find it here, whatever its status.")}
      actionLabel={t.msg(words.ask)}
      onAction={compose}
    />
  ) : scope === "volunteering" ? (
    <EmptyState
      emoji="🤝"
      title={t("mobile.cavalry.req.emptyVolunteeringTitle", "You haven't offered to help yet")}
      message={t("mobile.cavalry.req.emptyVolunteeringMessage", "Requests you offer to help with, or respond to, show up here.")}
    />
  ) : (
    <EmptyState emoji={words.emoji} title={t.msg(words.emptyTitle)} message={t.msg(words.emptyMessage)} actionLabel={t.msg(words.ask)} onAction={compose} />
  );

  return (
    <PageList<Cv.AidRequestCard>
      area="live"
      title={t.msg(words.listTitle)}
      right={
        <IconButton
          icon={searching ? "close" : "search"}
          label={searching ? t("mobile.cavalry.req.closeSearch", "Close search") : t("mobile.cavalry.req.searchLabel", "Search requests")}
          tone="glass"
          selected={searching}
          onPress={() => {
            if (searching) setSearch("");
            setSearching((x) => !x);
          }}
        />
      }
      action={{ label: t.msg(words.ask), icon: section === "RESCUE" ? "volunteer-activism" : "emergency", onPress: compose }}
      controls={controls}
      intro={intro}
      data={list.isError && !list.data ? [] : list.items}
      keyExtractor={(c) => c.id}
      renderItem={({ item }) => <AidRequestCard item={item} onPress={() => open(item)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={empty}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage && !list.isFetchNextPageError) void list.fetchNextPage();
      }}
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <LoadingMore />
        ) : list.isFetchNextPageError ? (
          <Button title={t("mobile.cavalry.req.loadMoreRetry", "Couldn't load more · Try again")} icon="refresh" variant="ghost" size="sm" onPress={() => void list.fetchNextPage()} />
        ) : undefined
      }
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
    />
  );
}
