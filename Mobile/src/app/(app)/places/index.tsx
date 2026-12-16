import { useEffect, useMemo, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCountries } from "@/features/auth";
import {
  canOpenSettings,
  countryLabel,
  FILTER_SETS_MAX,
  isPlaceType,
  LocationNotice,
  MapPreview,
  NearMeChip,
  openLocationSettings,
  PlaceCard,
  PlaceDivider,
  PlaceRowsSkeleton,
  PlacesMap,
  placeTypeFromSlug,
  PlaceTypeTiles,
  RadiusPills,
  type DirectoryView,
  type NearRadius,
  useDeviceLocation,
  toFilterSet,
  useDebounced,
  useDeleteFilterSet,
  usePlaceFilterSets,
  usePlaces,
  usePlaceTypeInfo,
  useSaveFilterSet,
  useStates,
} from "@/features/places";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, GroupHeading, IconButton, LoadingMore, PageList, promptText, SearchField, SelectField, TextField, Toggle, toast, usePageGutter } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

type Tab = "all" | "saved";

const sameTypes = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export default function PlacesDirectory() {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  const t = useT();

  const [tab, setTab] = useState<Tab>("all");
  // /places?category=<slug> (and the old /places/category/<slug>) preselect a type.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  // The site's slugs ("food-banks", "faith-groups") aren't the enum uppercased.
  const linkedType = placeTypeFromSlug(linkedCategory);
  const [types, setTypes] = useState<PM.PlaceType[]>(linkedType ? [linkedType] : []);
  const [donorOnly, setDonorOnly] = useState(false);
  const [countryId, setCountryId] = useCountryFilter();
  const [stateId, setStateId] = useState("");
  // Regions belong to one country, which can also change from the menu.
  useEffect(() => setStateId(""), [countryId]);
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState<DirectoryView>("list");
  const [searching, setSearching] = useState(false);
  const [radiusKm, setRadiusKm] = useState<NearRadius>(10);
  const loc = useDeviceLocation();
  const { height: windowHeight } = useWindowDimensions();
  const mapHeight = Math.round(Math.min(640, Math.max(340, windowHeight * 0.62)));

  const q = useDebounced(search.trim());
  const cityQ = useDebounced(city.trim());
  const countries = useCountries();
  const states = useStates(countryId);
  const info = usePlaceTypeInfo(countryId);
  const sets = usePlaceFilterSets();
  const saveSet = useSaveFilterSet();
  const deleteSet = useDeleteFilterSet();

  // There is no city parameter: the search text already matches the city, so a
  // city alone is sent as `q`, and results are then narrowed to that city here.
  const near = useMemo(() => (loc.position ? { lat: loc.position.lat, lng: loc.position.lng, km: radiusKm } : null), [loc.position, radiusKm]);
  const list = usePlaces({ types, donorOnly, countryId, stateId, q: q || cityQ, saved: tab === "saved", near, mappable: view === "map" });
  const places = useMemo(() => {
    const c = cityQ.toLowerCase();
    return c ? list.places.filter((p) => (p.city ?? "").toLowerCase().includes(c)) : list.places;
  }, [list.places, cityQ]);

  // The chip: off -> explain, ask, locate (cached for the session); on -> forget it.
  const toggleNear = () => {
    if (loc.position) loc.clear();
    else void loc.locate();
  };

  const stateOptions = states.data ?? [];
  const countryOptions = useMemo(
    () =>
      (countries.data ?? [])
        .map((c) => ({ value: c.id, label: countryLabel(c, t.locale), emoji: c.emojiFlag }))
        .sort((x, y) => x.label.localeCompare(y.label, t.locale)),
    [countries.data, t.locale],
  );
  const advancedCount = [donorOnly, !!countryId, !!stateId, !!city.trim()].filter(Boolean).length;
  const filtered = !!(types.length || donorOnly || countryId || stateId || city.trim() || search.trim());

  const toggleType = (type: PM.PlaceType) => setTypes((cur) => (cur.includes(type) ? cur.filter((x) => x !== type) : [...cur, type]));
  const clear = () => {
    setTypes([]);
    setDonorOnly(false);
    setCountryId("");
    setStateId("");
    setCity("");
    setSearch("");
  };

  const applySet = (s: PM.PlaceFilterSet) => {
    // Sets don't store a country (spec) — they re-apply against the current one.
    setTypes((s.filters.types ?? []).filter((x) => isPlaceType(x)));
    setDonorOnly(!!s.filters.donorOnly);
    setStateId(s.filters.stateId ?? "");
    setSearch(s.filters.q ?? "");
    setCity("");
    toast(t("mobile.places.filterSetApplied", "Applied “{name}”", { name: s.name }), "info");
  };
  const isActiveSet = (s: PM.PlaceFilterSet) =>
    sameTypes(s.filters.types ?? [], types) && !!s.filters.donorOnly === donorOnly && (s.filters.stateId ?? "") === stateId && (s.filters.q ?? "") === search.trim() && !city.trim();

  const saveCurrent = async () => {
    if ((sets.data?.length ?? 0) >= FILTER_SETS_MAX) {
      toast(t("mobile.places.filterSetsFull", "That's {max} saved filters — remove one first.", { max: t.number(FILTER_SETS_MAX) }), "error");
      return;
    }
    const name = await promptText({
      title: t("mobile.places.saveSearchTitle", "Save this search"),
      message: city.trim()
        ? t("mobile.places.saveSearchHintTown", "Saved searches keep the types, donor toggle, region and search text (not the country or town).")
        : t("mobile.places.saveSearchHint", "Saved searches keep the types, donor toggle, region and search text (not the country)."),
      placeholder: t("mobile.places.saveSearchPlaceholder", "e.g. Food near me"),
      confirmText: t("mobile.places.save", "Save"),
      required: true,
    });
    const n = name?.trim().slice(0, 80);
    if (!n) return;
    saveSet.mutate({ name: n, filters: toFilterSet({ types, donorOnly, stateId, q: search }) });
  };
  const removeSet = async (s: PM.PlaceFilterSet) => {
    const ok = await confirmAction({
      title: t("mobile.places.deleteSetTitle", "Delete “{name}”?", { name: s.name }),
      message: t("mobile.places.deleteSetMessage", "This only removes the saved search."),
      confirmText: t("mobile.places.delete", "Delete"),
      destructive: true,
    });
    if (ok) deleteSet.mutate(s.id);
  };

  const countText =
    near && places.length
      ? list.hasNextPage
        ? t("mobile.places.withinCountMore", "{count}+ within {km} km", { count: t.number(places.length), km: t.number(near.km) })
        : t("mobile.places.withinCount", "{count} within {km} km", { count: t.number(places.length), km: t.number(near.km) })
      : !near && list.total
        ? cityQ
          ? t("mobile.places.countInTown", "{count} in {town}", { count: t.number(places.length), town: cityQ })
          : view === "map"
            ? t.plural("mobile.places.countOnMap", list.total, { one: "{count} place on the map", other: "{count} places on the map" })
            : t.plural("mobile.places.placeCount", list.total, { one: "{count} place", other: "{count} places" })
        : null;

  const controls = searching ? (
    <SearchField
      value={search}
      onChangeText={setSearch}
      label={t("mobile.places.searchLabel", "Search places")}
      placeholder={t("mobile.places.searchPlaceholder", "Search by name, town or need")}
      returnKeyType="search"
      autoFocus={!search}
    />
  ) : undefined;

  const filtersPanel = showFilters ? (
    <Card padding={spacing.lg} style={{ gap: spacing.md }}>
      <SelectField
        label={t("mobile.places.country", "Country")}
        value={countryId}
        options={countryOptions}
        onChange={setCountryId}
        onClear={() => setCountryId("")}
        clearLabel={t("mobile.places.anyCountry", "Any country")}
        placeholder={countries.isPending ? t("mobile.places.loading", "Loading…") : t("mobile.places.anyCountry", "Any country")}
        searchable
        error={countries.isError ? t("mobile.places.countriesFailed", "Couldn't load the countries.") : undefined}
      />
      {countryId && stateOptions.length ? (
        <SelectField
          label={t("mobile.places.region", "Region")}
          value={stateId}
          options={stateOptions.map((s) => ({ value: s.id, label: s.name }))}
          onChange={setStateId}
          onClear={() => setStateId("")}
          clearLabel={t("mobile.places.anyRegion", "Any region")}
          placeholder={t("mobile.places.anyRegion", "Any region")}
          searchable={stateOptions.length > 12}
        />
      ) : null}
      <TextField
        label={t("mobile.places.townLabel", "Town or city")}
        value={city}
        onChangeText={setCity}
        placeholder={t("mobile.places.townPlaceholder", "e.g. Cork")}
        maxLength={120}
        autoCapitalize="words"
        hint={t("mobile.places.townHint", "Shows places in that town.")}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
        <AppText variant="label" style={{ flex: 1 }}>
          {t("mobile.places.donorOnly", "Only businesses that donate")}
        </AppText>
        <Toggle value={donorOnly} onValueChange={setDonorOnly} accessibilityLabel={t("mobile.places.donorOnly", "Only businesses that donate")} />
      </View>

      <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
        <GroupHeading label={t("mobile.places.savedSearches", "Saved searches")} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
          {(sets.data ?? []).map((s) => (
            <Chip key={s.id} label={s.name} active={isActiveSet(s)} onPress={() => applySet(s)} onClear={() => void removeSet(s)} />
          ))}
          <Button
            title={saveSet.isPending ? t("mobile.places.saving", "Saving…") : t("mobile.places.saveSearch", "Save this search")}
            icon="bookmark-add"
            variant="tonal"
            size="sm"
            disabled={saveSet.isPending}
            onPress={() => void saveCurrent()}
          />
        </View>
        {sets.data?.length ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.places.setsHint", "Tap a saved search to apply it · ✕ deletes it")}
          </AppText>
        ) : null}
      </View>
    </Card>
  ) : null;

  const chips = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}
    >
      <NearMeChip on={!!loc.position} locating={loc.locating} km={radiusKm} onPress={toggleNear} />
      <PlaceTypeTiles tiles={info.tiles} selected={types} onToggle={toggleType} />
      <Chip label={t("mobile.places.tabSaved", "Saved")} active={tab === "saved"} onPress={() => setTab(tab === "saved" ? "all" : "saved")} />
      <Chip
        label={t("mobile.places.filters", "Filters")}
        count={advancedCount || undefined}
        highlight
        active={showFilters}
        onPress={() => setShowFilters((x) => !x)}
      />
    </ScrollView>
  );

  const countRow =
    countText || filtered || view === "map" ? (
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
        <AppText variant="caption" tone="muted" style={{ flex: 1, minWidth: 120 }}>
          {[countText, loc.position ? t("mobile.places.nearMeHint", "Closest first · your location is only used to sort, never saved") : null].filter(Boolean).join(" · ")}
        </AppText>
        {view === "map" ? <Button title={t("mobile.places.showList", "Show the list")} icon="view-list" variant="ghost" size="sm" onPress={() => setView("list")} /> : null}
        {filtered ? (
          <Button title={t("mobile.places.clear", "Clear")} icon="close" variant="ghost" size="sm" onPress={clear} accessibilityLabel={t("mobile.places.clearFiltersA11y", "Clear all filters")} />
        ) : null}
      </View>
    ) : null;

  const intro = (
    <View style={{ gap: spacing.md }}>
      {view === "list" ? (
        <MapPreview count={countText ?? undefined} onPress={() => setView("map")} />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {countRow}
          {list.hasNextPage ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.places.mapCapped", "The map shows the first {shown} of {total} — narrow it down with a type, Near me or a region.", {
                shown: t.number(200),
                total: t.number(list.total),
              })}
            </AppText>
          ) : null}
          {places.length && !list.isError ? (
            <PlacesMap
              places={places}
              metaFor={info.metaFor}
              user={loc.position}
              showUserDot={loc.granted && !!loc.position}
              showDistance={!!near}
              height={mapHeight}
              onOpen={(p) => router.push(`/places/${p.slug}`)}
            />
          ) : null}
        </View>
      )}
      {chips}
      {loc.position ? <RadiusPills value={radiusKm} onChange={setRadiusKm} /> : null}
      {!loc.position && loc.message ? (
        <LocationNotice message={loc.message} settings={!loc.canAskAgain && canOpenSettings} onSettings={openLocationSettings} onRetry={() => void loc.locate()} onDismiss={loc.dismiss} />
      ) : null}
      {filtersPanel}
      {view === "list" ? countRow : null}
    </View>
  );

  const empty = list.isPending ? (
    <PlaceRowsSkeleton />
  ) : list.isError ? (
    <ErrorView error={list.error} onRetry={() => void list.refetch()} />
  ) : near ? (
    <EmptyState
      emoji="📡"
      title={
        view === "map"
          ? t("mobile.places.nothingPinnedWithin", "Nothing with a map pin within {km} km", { km: t.number(near.km) })
          : t("mobile.places.nothingWithin", "Nothing within {km} km", { km: t.number(near.km) })
      }
      message={
        near.km < 50
          ? t("mobile.places.nothingWithinWiden", "Try a wider radius, fewer filters — or add a place you know.")
          : t("mobile.places.nothingWithinTurnOff", "Try fewer filters, or turn off Near me to see everywhere.")
      }
      actionLabel={near.km < 50 ? t("mobile.places.searchWithinKm", "Search within {km} km", { km: t.number(50) }) : t("mobile.places.turnOffNearMe", "Turn off Near me")}
      onAction={() => (near.km < 50 ? setRadiusKm(50) : loc.clear())}
    />
  ) : view === "map" && !filtered && tab === "all" ? (
    <EmptyState
      emoji="🗺️"
      title={t("mobile.places.emptyMapTitle", "No places on the map yet")}
      message={t("mobile.places.emptyMapMessage", "Places appear here once they have an address we could find. The list may still have some.")}
      actionLabel={t("mobile.places.showList", "Show the list")}
      onAction={() => setView("list")}
    />
  ) : tab === "saved" && !filtered ? (
    <EmptyState
      emoji="🔖"
      title={t("mobile.places.emptySavedTitle", "No saved places yet")}
      message={t("mobile.places.emptySavedMessage", "Tap the bookmark on any place to keep it here for later.")}
      actionLabel={t("mobile.places.browseDirectory", "Browse the directory")}
      onAction={() => setTab("all")}
    />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={search.trim() ? t("mobile.places.nothingFor", "Nothing for “{query}”", { query: search.trim() }) : t("mobile.places.noMatchTitle", "No places match these filters")}
      message={t("mobile.places.noMatchMessage", "Try fewer filters — or add a place you know so others can find it.")}
      actionLabel={t("mobile.places.addPlace", "Add a place")}
      onAction={() => router.push("/places/new")}
    />
  ) : (
    <EmptyState
      emoji="🗺️"
      title={t("mobile.places.emptyTitle", "No places listed yet")}
      message={t("mobile.places.emptyMessage", "Know a food bank, clinic or shelter? Add it so others can find help.")}
      actionLabel={t("mobile.places.addPlace", "Add a place")}
      onAction={() => router.push("/places/new")}
    />
  );

  return (
    <PageList<PM.PlaceCard>
      area="places"
      title={t("mobile.places.title", "Places")}
      back={false}
      right={
        <IconButton
          icon={searching ? "close" : "search"}
          label={searching ? t("mobile.places.closeSearch", "Close search") : t("mobile.places.searchLabel", "Search places")}
          tone="glass"
          selected={searching}
          onPress={() => {
            if (searching) setSearch("");
            setSearching((x) => !x);
          }}
        />
      }
      action={{ label: t("mobile.places.addPlace", "Add a place"), icon: "add", onPress: () => router.push("/places/new") }}
      controls={controls}
      intro={intro}
      data={view === "map" || (list.isError && !list.data) ? [] : places}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PlaceCard place={item} meta={info.metaFor(item.type)} showDistance={!!near} onPress={() => router.push(`/places/${item.slug}`)} />}
      ItemSeparatorComponent={PlaceDivider}
      ListEmptyComponent={view === "map" && places.length && !list.isError ? undefined : empty}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (view === "list" && list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void info.query.refetch();
        void sets.refetch();
      }}
    />
  );
}
