import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCountries } from "@/features/auth";
import {
  canOpenSettings,
  countryLabel,
  FILTER_SETS_MAX,
  isPlaceType,
  LocationNotice,
  NearMeChip,
  openLocationSettings,
  PlaceCard,
  PlacesMap,
  PlaceTypeTiles,
  RadiusPills,
  ViewToggle,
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
import { alpha, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Button, Checkbox, Chip, EmptyState, ErrorView, Icon, LoadingView, PageList, promptText, SearchField, SegmentedControl, SelectField, TextField, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

type Tab = "all" | "saved";

const sameTypes = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export default function PlacesDirectory() {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const a = useArea("places");
  const t = useT();

  const [tab, setTab] = useState<Tab>("all");
  // /places?category=<slug> (and the old /places/category/<slug>) preselect a type.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const linkedType = (linkedCategory ?? "").toUpperCase().replace(/-/g, "_");
  const [types, setTypes] = useState<PM.PlaceType[]>(isPlaceType(linkedType) ? [linkedType] : []);
  const [donorOnly, setDonorOnly] = useState(false);
  const [countryId, setCountryId] = useCountryFilter();
  const [stateId, setStateId] = useState("");
  // Regions belong to one country, which can also change from the menu.
  useEffect(() => setStateId(""), [countryId]);
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState<DirectoryView>("list");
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

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl<Tab>
        options={[
          { value: "all", emoji: "📍", label: t("mobile.places.tabDirectory", "Directory") },
          { value: "saved", emoji: "🔖", label: t("mobile.places.tabSaved", "Saved") },
        ]}
        value={tab}
        onChange={setTab}
        color={a.strong}
        accessibilityLabel={t("mobile.places.tabsA11y", "Which places to show")}
      />
      <SearchField
        value={search}
        onChangeText={setSearch}
        label={t("mobile.places.searchLabel", "Search places")}
        placeholder={t("mobile.places.searchPlaceholder", "Search by name, town or need")}
        returnKeyType="search"
      />
    </View>
  );

  const filtersPanel = showFilters ? (
    <View style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.xl - 2, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: tinted(a.color, "0A") }}>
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
      <Checkbox checked={donorOnly} onChange={setDonorOnly} label={t("mobile.places.donorOnly", "Only businesses that donate")} />
    </View>
  ) : null;

  const setsRow = (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}>
        <Pressable
          onPress={() => void saveCurrent()}
          disabled={saveSet.isPending}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.places.saveSearch", "Save this search")}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xs,
            minHeight: 36,
            paddingHorizontal: spacing.md,
            borderRadius: radius.pill,
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: alpha(a.color, "88"),
            opacity: saveSet.isPending ? 0.6 : 1,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          })}
          hitSlop={spacing.xs}
        >
          <Icon name="bookmark-add" size={16} color={a.text} />
          <AppText variant="chip" style={{ color: a.text }}>
            {saveSet.isPending ? t("mobile.places.saving", "Saving…") : t("mobile.places.saveSearch", "Save this search")}
          </AppText>
        </Pressable>
        {(sets.data ?? []).map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            emoji="🔖"
            active={isActiveSet(s)}
            onPress={() => applySet(s)}
            onClear={() => void removeSet(s)}
            color={a.color}
            activeColor={a.strong}
            textColor={a.text}
          />
        ))}
      </View>
      {sets.data?.length ? (
        <AppText variant="micro" tone="muted" style={{ fontWeight: "600", letterSpacing: 0 }}>
          {t("mobile.places.setsHint", "Tap a saved search to apply it · ✕ deletes it")}
        </AppText>
      ) : null}
    </View>
  );

  const intro = (
    <View style={{ gap: spacing.md }}>
      <PlaceTypeTiles tiles={info.tiles} selected={types} onToggle={toggleType} />
      <ViewToggle value={view} onChange={setView} />
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
          <NearMeChip on={!!loc.position} locating={loc.locating} km={radiusKm} onPress={toggleNear} />
          {loc.position ? (
            <AppText variant="caption" tone="muted" style={{ flex: 1, minWidth: 140 }}>
              {t("mobile.places.nearMeHint", "Closest first · your location stays on this phone")}
            </AppText>
          ) : null}
        </View>
        {loc.position ? <RadiusPills value={radiusKm} onChange={setRadiusKm} /> : null}
        {!loc.position && loc.message ? (
          <LocationNotice
            message={loc.message}
            settings={!loc.canAskAgain && canOpenSettings}
            onSettings={openLocationSettings}
            onRetry={() => void loc.locate()}
            onDismiss={loc.dismiss}
          />
        ) : null}
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" }}>
        <Button
          title={advancedCount ? t("mobile.places.filtersCount", "Filters · {count}", { count: t.number(advancedCount) }) : t("mobile.places.filters", "Filters")}
          icon={showFilters ? "expand-less" : "tune"}
          variant="tonal"
          size="sm"
          color={a.color}
          textColor={a.text}
          onPress={() => setShowFilters((s) => !s)}
          accessibilityLabel={
            showFilters
              ? advancedCount
                ? t("mobile.places.hideFiltersActiveA11y", "Hide filters, {count} active", { count: t.number(advancedCount) })
                : t("mobile.places.hideFiltersA11y", "Hide filters")
              : advancedCount
                ? t("mobile.places.showFiltersActiveA11y", "Show filters, {count} active", { count: t.number(advancedCount) })
                : t("mobile.places.showFiltersA11y", "Show filters")
          }
        />
        {filtered ? (
          <Button
            title={t("mobile.places.clear", "Clear")}
            icon="close"
            variant="ghost"
            size="sm"
            color={colors.textMuted}
            onPress={clear}
            accessibilityLabel={t("mobile.places.clearFiltersA11y", "Clear all filters")}
          />
        ) : null}
        <View style={{ flex: 1 }} />
        {near && places.length ? (
          <AppText variant="caption" tone="muted">
            {list.hasNextPage
              ? t("mobile.places.withinCountMore", "{count}+ within {km} km", { count: t.number(places.length), km: t.number(near.km) })
              : t("mobile.places.withinCount", "{count} within {km} km", { count: t.number(places.length), km: t.number(near.km) })}
          </AppText>
        ) : !near && list.total ? (
          <AppText variant="caption" tone="muted">
            {cityQ
              ? t("mobile.places.countInTown", "{count} in {town}", { count: t.number(places.length), town: cityQ })
              : view === "map"
                ? t.plural("mobile.places.countOnMap", list.total, { one: "{count} place on the map", other: "{count} places on the map" })
                : t.plural("mobile.places.placeCount", list.total, { one: "{count} place", other: "{count} places" })}
          </AppText>
        ) : null}
      </View>
      {filtersPanel}
      {setsRow}
    </View>
  );

  const empty = list.isPending ? (
    <LoadingView />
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
      color={a.color}
      actionLabel={near.km < 50 ? t("mobile.places.searchWithinKm", "Search within {km} km", { km: t.number(50) }) : t("mobile.places.turnOffNearMe", "Turn off Near me")}
      onAction={() => (near.km < 50 ? setRadiusKm(50) : loc.clear())}
    />
  ) : view === "map" && !filtered && tab === "all" ? (
    <EmptyState
      emoji="🗺️"
      title={t("mobile.places.emptyMapTitle", "No places on the map yet")}
      message={t("mobile.places.emptyMapMessage", "Places appear here once they have an address we could find. The list may still have some.")}
      color={a.color}
      actionLabel={t("mobile.places.showList", "Show the list")}
      onAction={() => setView("list")}
    />
  ) : tab === "saved" && !filtered ? (
    <EmptyState
      emoji="🔖"
      title={t("mobile.places.emptySavedTitle", "No saved places yet")}
      message={t("mobile.places.emptySavedMessage", "Tap the bookmark on any place to keep it here for later.")}
      color={a.color}
      actionLabel={t("mobile.places.browseDirectory", "Browse the directory")}
      onAction={() => setTab("all")}
    />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={search.trim() ? t("mobile.places.nothingFor", "Nothing for “{query}”", { query: search.trim() }) : t("mobile.places.noMatchTitle", "No places match these filters")}
      message={t("mobile.places.noMatchMessage", "Try fewer filters — or add a place you know so others can find it.")}
      color={a.color}
      actionLabel={t("mobile.places.addPlace", "Add a place")}
      onAction={() => router.push("/places/new")}
    />
  ) : (
    <EmptyState
      emoji="🗺️"
      title={t("mobile.places.emptyTitle", "No places listed yet")}
      message={t("mobile.places.emptyMessage", "Know a food bank, clinic or shelter? Add it so others can find help.")}
      color={a.color}
      actionLabel={t("mobile.places.addPlace", "Add a place")}
      onAction={() => router.push("/places/new")}
    />
  );

  const mapPanel = (
    <View style={{ gap: spacing.sm }}>
      {list.hasNextPage ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.places.mapCapped", "The map shows the first {shown} of {total} — narrow it down with a type, Near me or a region.", {
            shown: t.number(200),
            total: t.number(list.total),
          })}
        </AppText>
      ) : null}
      <PlacesMap
        places={places}
        metaFor={info.metaFor}
        user={loc.position}
        showUserDot={loc.granted && !!loc.position}
        showDistance={!!near}
        height={mapHeight}
        onOpen={(p) => router.push(`/places/${p.slug}`)}
      />
    </View>
  );

  return (
    <PageList<PM.PlaceCard>
      area="places"
      title={t("mobile.places.title", "Places")}
      subtitle={t("mobile.places.subtitle", "Clinics, food banks, shelters and kind businesses near you.")}
      back
      action={{ label: t("mobile.places.addPlace", "Add a place"), icon: "add-location-alt", onPress: () => router.push("/places/new") }}
      controls={controls}
      intro={intro}
      data={view === "map" || (list.isError && !list.data) ? [] : places}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PlaceCard place={item} meta={info.metaFor(item.type)} showDistance={!!near} onPress={() => router.push(`/places/${item.slug}`)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={view === "map" && places.length && !list.isError ? mapPanel : empty}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (view === "list" && list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
      }}
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => {
        void list.refetch();
        void info.query.refetch();
        void sets.refetch();
      }}
    />
  );
}
