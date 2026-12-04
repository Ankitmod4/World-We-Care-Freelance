import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CountryPicker, useCountries } from "@/features/auth";
import { countryLabel } from "@/features/places/format";
import { SEARCH_KINDS, useSearch } from "@/features/search";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { appRouteFor, openWebPath } from "@/lib/utils/web-path";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Emoji, Avatar, Chip, EmptyState, ErrorView, GroupHeading, Icon, PageList, SearchField } from "@/ui";
import type { Account } from "@/types/api-types";

type Row = { kind: "heading"; label: string; count: number } | { kind: "hit"; hit: Account.AccountSearchHit };

function HitRow({ hit }: { hit: Account.AccountSearchHit }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("search");
  const t = useT();
  const open = () => (hit.kind === "member" ? router.push(`/u/${hit.id}`) : openWebPath(hit.href));
  const subtitle = hit.onlineLabel ? t("mobile.search.online", "Online") : hit.subtitle;

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={[hit.title, subtitle].filter(Boolean).join(". ")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm, opacity: pressed ? 0.7 : 1 })}
    >
      {hit.kind === "member" ? (
        <Avatar uri={hit.avatarUrl} name={hit.title} size={40} color={a.color} />
      ) : (
        <View style={{ width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: alpha(a.color, "1F") }}>
          <Emoji size="md">{hit.emoji}</Emoji>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <AppText variant="cardTitle" numberOfLines={1}>
          {hit.title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Icon name={hit.kind === "member" || appRouteFor(hit.href) ? "chevron-right" : "open-in-new"} size={18} color={colors.textSubtle} />
    </Pressable>
  );
}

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
      out.push({ kind: "heading", label: `${k.emoji} ${t.msg(k.label)}`, count: search.data?.counts[k.kind] ?? group.length });
      group.forEach((hit) => out.push({ kind: "hit", hit }));
    }
    return out;
  }, [search.data, t]);

  const waiting = search.enabled && search.isFetching && !search.data;

  return (
    <PageList<Row>
      area="search"
      title={t("mobile.search.title", "Search 🔎")}
      subtitle={t("mobile.search.subtitle", "Members, rooms, articles, events, campaigns and places.")}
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
              {t("mobile.search.countryHint", "The country narrows places, events and campaigns.")}
            </AppText>
          ) : null}
        </View>
      }
      data={search.enabled ? rows : []}
      keyExtractor={(r) => (r.kind === "heading" ? `h-${r.label}` : `${r.hit.kind}-${r.hit.id}`)}
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.md }}>
            <GroupHeading label={item.label} count={item.count} color={a.text} />
          </View>
        ) : (
          <HitRow hit={item.hit} />
        )
      }
      ListEmptyComponent={
        !search.enabled ? (
          <EmptyState emoji="🔎" title={t("mobile.search.idleTitle", "Search the whole community")} message={t("mobile.search.idleMessage", "Type at least two letters.")} color={a.color} />
        ) : waiting ? (
          <ActivityIndicator color={a.color} style={{ margin: spacing.xl }} />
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
