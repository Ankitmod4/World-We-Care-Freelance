import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCountries } from "@/features/auth";
import {
  FILTER_SETS_MAX,
  isPlaceType,
  openResultsMap,
  PlaceCard,
  PlaceTypeTiles,
  toFilterSet,
  useDebounced,
  useDeleteFilterSet,
  usePlaceFilterSets,
  usePlaces,
  usePlaceTypeInfo,
  useSaveFilterSet,
  useStates,
} from "@/features/places";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, Checkbox, Chip, EmptyState, ErrorView, Icon, LoadingView, PageList, promptText, SearchField, SegmentedControl, SelectField, TextField, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

type Tab = "all" | "saved";

const sameTypes = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export default function PlacesDirectory() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("places");

  const [tab, setTab] = useState<Tab>("all");
  // /places?category=<slug> (and the old /places/category/<slug>) preselect a type.
  const { category: linkedCategory } = useLocalSearchParams<{ category?: string }>();
  const linkedType = (linkedCategory ?? "").toUpperCase().replace(/-/g, "_");
  const [types, setTypes] = useState<PM.PlaceType[]>(isPlaceType(linkedType) ? [linkedType] : []);
  const [donorOnly, setDonorOnly] = useState(false);
  const [countryId, setCountryId] = useState("");
  const [stateId, setStateId] = useState("");
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);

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
  const list = usePlaces({ types, donorOnly, countryId, stateId, q: q || cityQ, saved: tab === "saved" });
  const places = useMemo(() => {
    const c = cityQ.toLowerCase();
    return c ? list.places.filter((p) => (p.city ?? "").toLowerCase().includes(c)) : list.places;
  }, [list.places, cityQ]);
  const mappable = places.some((p) => typeof p.latitude === "number" && typeof p.longitude === "number");

  const stateOptions = states.data ?? [];
  const advancedCount = [donorOnly, !!countryId, !!stateId, !!city.trim()].filter(Boolean).length;
  const filtered = !!(types.length || donorOnly || countryId || stateId || city.trim() || search.trim());

  const toggleType = (t: PM.PlaceType) => setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const changeCountry = (id: string) => {
    setCountryId(id);
    setStateId(""); // regions belong to one country
  };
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
    setTypes((s.filters.types ?? []).filter((t) => isPlaceType(t)));
    setDonorOnly(!!s.filters.donorOnly);
    setStateId(s.filters.stateId ?? "");
    setSearch(s.filters.q ?? "");
    setCity("");
    toast(`Applied “${s.name}”`, "info");
  };
  const isActiveSet = (s: PM.PlaceFilterSet) =>
    sameTypes(s.filters.types ?? [], types) && !!s.filters.donorOnly === donorOnly && (s.filters.stateId ?? "") === stateId && (s.filters.q ?? "") === search.trim() && !city.trim();

  const saveCurrent = async () => {
    if ((sets.data?.length ?? 0) >= FILTER_SETS_MAX) {
      toast("That's 20 saved filters — remove one first.", "error");
      return;
    }
    const name = await promptText({
      title: "Save this search 🔖",
      message: city.trim() ? "Saved searches keep the types, donor toggle, region and search text (not the country or town)." : "Saved searches keep the types, donor toggle, region and search text (not the country).",
      placeholder: "e.g. Food near me",
      confirmText: "Save",
      required: true,
    });
    const n = name?.trim().slice(0, 80);
    if (!n) return;
    saveSet.mutate({ name: n, filters: toFilterSet({ types, donorOnly, stateId, q: search }) });
  };
  const removeSet = async (s: PM.PlaceFilterSet) => {
    if (await confirmAction({ title: `Delete “${s.name}”?`, message: "This only removes the saved search.", confirmText: "Delete", destructive: true })) deleteSet.mutate(s.id);
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl<Tab>
        options={[
          { value: "all", label: "📍 Directory" },
          { value: "saved", label: "🔖 Saved" },
        ]}
        value={tab}
        onChange={setTab}
        color={a.strong}
        accessibilityLabel="Which places to show"
      />
      <SearchField value={search} onChangeText={setSearch} label="Search places" placeholder="Search by name, town or what they need" returnKeyType="search" />
    </View>
  );

  const filtersPanel = showFilters ? (
    <View style={{ gap: spacing.md, padding: spacing.md, borderRadius: radius.xl - 2, borderWidth: 1, borderColor: alpha(a.color, "40"), backgroundColor: alpha(a.color, "0A") }}>
      <SelectField
        label="Country"
        value={countryId}
        options={(countries.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emojiFlag }))}
        onChange={changeCountry}
        onClear={() => changeCountry("")}
        clearLabel="Any country"
        placeholder={countries.isPending ? "Loading…" : "Any country"}
        searchable
        error={countries.isError ? "Couldn't load the countries." : undefined}
      />
      {countryId && stateOptions.length ? (
        <SelectField
          label="Region"
          value={stateId}
          options={stateOptions.map((s) => ({ value: s.id, label: s.name }))}
          onChange={setStateId}
          onClear={() => setStateId("")}
          clearLabel="Any region"
          placeholder="Any region"
          searchable={stateOptions.length > 12}
        />
      ) : null}
      <TextField label="Town or city" value={city} onChangeText={setCity} placeholder="e.g. Cork" maxLength={120} autoCapitalize="words" hint="Shows places in that town." />
      <Checkbox checked={donorOnly} onChange={setDonorOnly} label="💝 Only businesses that donate" />
      <AppText variant="caption" tone="muted">
        📡 Location isn't used — search by town or region to find places near you.
      </AppText>
    </View>
  ) : null;

  const setsRow = (
    <View style={{ gap: spacing.xs }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}>
        <Pressable
          onPress={() => void saveCurrent()}
          disabled={saveSet.isPending}
          accessibilityRole="button"
          accessibilityLabel="Save this search"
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
          <AppText variant="caption" style={{ color: a.text, fontWeight: "700" }}>
            {saveSet.isPending ? "Saving…" : "Save this search"}
          </AppText>
        </Pressable>
        {(sets.data ?? []).map((s) => (
          <Chip
            key={s.id}
            label={`🔖 ${s.name}`}
            active={isActiveSet(s)}
            onPress={() => applySet(s)}
            onClear={() => void removeSet(s)}
            color={a.color}
            activeColor={a.strong}
            textColor={a.text}
          />
        ))}
      </ScrollView>
      {sets.data?.length ? (
        <AppText variant="micro" tone="muted" style={{ fontWeight: "600", letterSpacing: 0 }}>
          Tap a saved search to apply it · ✕ deletes it
        </AppText>
      ) : null}
    </View>
  );

  const intro = (
    <View style={{ gap: spacing.md }}>
      <PlaceTypeTiles tiles={info.tiles} selected={types} onToggle={toggleType} />
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" }}>
        <Button
          title={advancedCount ? `Filters · ${advancedCount}` : "Filters"}
          icon={showFilters ? "expand-less" : "tune"}
          variant="tonal"
          size="sm"
          color={a.color}
          textColor={a.text}
          onPress={() => setShowFilters((s) => !s)}
          accessibilityLabel={`${showFilters ? "Hide" : "Show"} filters${advancedCount ? `, ${advancedCount} active` : ""}`}
        />
        {mappable ? (
          <Button title="Map" icon="map" variant="tonal" size="sm" color={a.second} textColor={colors.text} onPress={() => openResultsMap(places)} accessibilityLabel="Open these results in your maps app" />
        ) : null}
        {filtered ? <Button title="Clear" icon="close" variant="ghost" size="sm" color={colors.textMuted} onPress={clear} accessibilityLabel="Clear all filters" /> : null}
        <View style={{ flex: 1 }} />
        {list.total ? (
          <AppText variant="caption" tone="muted">
            {cityQ ? `${places.length} in ${cityQ}` : `${list.total} ${list.total === 1 ? "place" : "places"}`}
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
  ) : tab === "saved" && !filtered ? (
    <EmptyState emoji="🔖" title="No saved places yet" message="Tap the bookmark on any place to keep it here for later." color={a.color} actionLabel="Browse the directory" onAction={() => setTab("all")} />
  ) : filtered ? (
    <EmptyState
      emoji="🔍"
      title={search.trim() ? `Nothing for “${search.trim()}”` : "No places match these filters"}
      message="Try fewer filters — or add a place you know so others can find it."
      color={a.color}
      actionLabel="Add a place"
      onAction={() => router.push("/places/new")}
    />
  ) : (
    <EmptyState emoji="🗺️" title="No places listed yet" message="Know a food bank, clinic or shelter? Add it so others can find help." color={a.color} actionLabel="Add a place" onAction={() => router.push("/places/new")} />
  );

  return (
    <PageList<PM.PlaceCard>
      area="places"
      title="Places 📍"
      subtitle="Clinics, food banks, shelters and kind businesses near you."
      back
      action={{ label: "Add a place", icon: "add-location-alt", onPress: () => router.push("/places/new") }}
      controls={controls}
      intro={intro}
      data={list.isError && !list.data ? [] : places}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PlaceCard place={item} meta={info.metaFor(item.type)} onPress={() => router.push(`/places/${item.slug}`)} />}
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
        void info.query.refetch();
        void sets.refetch();
      }}
    />
  );
}
