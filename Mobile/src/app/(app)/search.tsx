import { useMemo, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { CountryPicker, useCountries } from "@/features/auth";
import { countryLabel } from "@/features/places/format";
import { SEARCH_KINDS, SearchHitRow, useSearch } from "@/features/search";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Chip, EmptyState, ErrorView, GroupHeading, LoadingView, PageList, SearchField } from "@/ui";
import type { Account } from "@/types/api-types";

type Row = { kind: "heading"; label: string; emoji: string; count: number } | { kind: "hit"; hit: Account.AccountSearchHit };

export default function SearchScreen() {
  const { spacing } = useTheme();
  const a = useArea("search");
  const t = useT();
  const { q = "" } = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(q);
  // Narrows places, events and campaigns only (GET /api/user/search?countryId=).
  const [countryId, setCountryId] = useCountryFilter();
  const countries = useCountries();
  const country = countries.data?.find((c) => c.id === countryId);
  const search = useSearch(text, countryId || undefined);

  const rows = useMemo<Row[]>(() => {
    const hits = search.data?.hits ?? [];
    const out: Row[] = [];
    for (const k of SEARCH_KINDS) {
      const group = hits.filter((h) => h.kind === k.kind);
      if (!group.length) continue;
      out.push({ kind: "heading", label: t.msg(k.label), emoji: k.emoji, count: search.data?.counts[k.kind] ?? group.length });
      group.forEach((hit) => out.push({ kind: "hit", hit }));
    }
    return out;
  }, [search.data, t]);

  const waiting = search.enabled && search.isFetching && !search.data;

  return (
    <PageList<Row>
      area="search"
      title={t("mobile.search.title", "Search")}
      subtitle={t("mobile.search.subtitle", "People, rooms, places, events, live, campaigns, petitions, town heroes and articles.")}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={text} onChangeText={setText} label={t("mobile.search.fieldLabel", "Search World We Care")} placeholder={t("mobile.search.placeholder", "What are you looking for?")} autoFocus />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
            <Chip label={t("mobile.search.everywhere", "Everywhere")} emoji="🌍" color={a.color} activeColor={a.strong} textColor={a.text} active={!countryId} onPress={() => setCountryId("")} />
            <CountryPicker
              value={countryId}
              onChange={setCountryId}
              renderTrigger={({ open }) => (
                <Chip
                  label={country ? countryLabel(country, t.locale) : t("mobile.search.chooseCountry", "Choose a country")}
                  emoji={country?.emojiFlag ?? "📍"}
                  color={a.color}
                  activeColor={a.strong}
                  textColor={a.text}
                  active={!!countryId}
                  onPress={open}
                />
              )}
            />
          </View>
          {countryId ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.search.countryHint", "The country narrows places, events, live streams, campaigns, petitions and town heroes.")}
            </AppText>
          ) : null}
        </View>
      }
      data={search.enabled ? rows : []}
      keyExtractor={(r) => (r.kind === "heading" ? `h-${r.label}` : `${r.hit.kind}-${r.hit.id}`)}
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.md }}>
            <GroupHeading emoji={item.emoji} label={item.label} count={item.count} color={a.text} />
          </View>
        ) : (
          <SearchHitRow hit={item.hit} />
        )
      }
      ListEmptyComponent={
        !search.enabled ? (
          <EmptyState emoji="🔎" title={t("mobile.search.idleTitle", "Search the whole community")} message={t("mobile.search.idleMessage", "Type at least two letters.")} color={a.color} />
        ) : waiting ? (
          <LoadingView />
        ) : search.isError ? (
          <ErrorView error={search.error} onRetry={() => search.refetch()} />
        ) : (
          <EmptyState emoji="🌫️" title={t("mobile.search.noResults", "Nothing for “{query}”", { query: search.q })} message={t("mobile.search.noResultsMessage", "Try a different word or a shorter search.")} color={a.color} actionLabel={t("mobile.search.clear", "Clear search")} onAction={() => setText("")} />
        )
      }
      ListFooterComponent={
        search.data?.truncated && rows.length ? (
          <AppText variant="caption" tone="muted" align="center" style={{ marginTop: spacing.lg }}>
            {t("mobile.search.truncated", "Showing the top results for each kind. Add more words to narrow it down.")}
          </AppText>
        ) : undefined
      }
    />
  );
}
