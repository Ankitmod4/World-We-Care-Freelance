/**
 * Search (account.md → Search → Site-wide search), as designed: back square
 * and the search box on one row, a row of kind chips (All, Members, Places…)
 * plus the country chip, then results grouped under gold labels. Members get
 * an Aurora Follow button; everything else is a row with a gold icon tile.
 * GET /api/user/search?q&countryId (country narrows places, events, live,
 * campaigns, petitions and town heroes).
 */
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CountryPicker, useCountries, useSession } from "@/features/auth";
import { countryLabel } from "@/features/places/format";
import { openSearchHit, SEARCH_KINDS, useSearch } from "@/features/search";
import { FollowButton, useFollowing } from "@/features/social";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { appRouteFor } from "@/lib/utils/web-path";
import { useTheme } from "@/theme";
import { AppText, Avatar, Chip, EmptyState, ErrorView, Icon, IconButton, ListRow, SearchField, SectionHeader, SkeletonRow, useBottomSpace, usePageGutter, type IconName } from "@/ui";
import type { Account } from "@/types/api-types";

type Kind = Account.AccountSearchKind;
type Row = { kind: "heading"; id: string; label: string } | { kind: "hit"; hit: Account.AccountSearchHit; last: boolean };

const KIND_ICON: Record<Kind, IconName> = {
  member: "person",
  post: "forum",
  room: "chat-bubble-outline",
  place: "place",
  event: "event",
  live: "live-tv",
  campaign: "campaign",
  petition: "how-to-vote",
  hero: "emoji-events",
  article: "article",
};

function MemberRow({ hit, following, isMe, last }: { hit: Account.AccountSearchHit; following: boolean | undefined; isMe: boolean; last: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const subtitle = hit.onlineLabel ? t("mobile.search.online", "Online") : hit.subtitle;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.md,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <Pressable
        onPress={() => openSearchHit(hit)}
        accessibilityRole="button"
        accessibilityLabel={[hit.title, subtitle].filter(Boolean).join(". ")}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md + 2, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={hit.avatarUrl} name={hit.title} size={42} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{hit.title}</AppText>
          {subtitle ? (
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 18.5 }}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {!isMe && following !== undefined ? <FollowButton userId={hit.id} name={hit.title} following={following} /> : null}
    </View>
  );
}

function HitRow({ hit, last }: { hit: Account.AccountSearchHit; last: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const subtitle = hit.onlineLabel
    ? t("mobile.search.online", "Online")
    : hit.anonymous
      ? t("mobile.feed.anonymousMember", "Anonymous member")
      : (hit.subtitle ?? undefined);
  const inApp = !!appRouteFor(hit.href);
  return (
    <ListRow
      icon={KIND_ICON[hit.kind]}
      title={hit.title}
      subtitle={subtitle}
      divider={!last}
      onPress={() => openSearchHit(hit)}
      trailing={<Icon name={inApp ? "chevron-right" : "open-in-new"} size={18} color={colors.textMuted} />}
      accessibilityHint={inApp ? undefined : t("mobile.search.opensWebsite", "Opens on the website")}
    />
  );
}

export default function SearchScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const bottom = useBottomSpace();
  const { q = "" } = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(q);
  const [only, setOnly] = useState<Kind | null>(null);
  // Narrows places, events and campaigns only (GET /api/user/search?countryId=).
  const [countryId, setCountryId] = useCountryFilter();
  const countries = useCountries();
  const country = countries.data?.find((c) => c.id === countryId);
  const search = useSearch(text, countryId || undefined);
  const me = useSession((s) => s.user);
  const following = useFollowing(me?.id ?? "");
  const followingIds = useMemo(() => (following.data ? new Set(following.data.map((u) => u.id)) : null), [following.data]);

  const kindsFound = useMemo(() => SEARCH_KINDS.filter((k) => (search.data?.hits ?? []).some((h) => h.kind === k.kind)), [search.data]);
  const active = only && kindsFound.some((k) => k.kind === only) ? only : null;

  const rows = useMemo<Row[]>(() => {
    const hits = search.data?.hits ?? [];
    const out: Row[] = [];
    for (const k of SEARCH_KINDS) {
      if (active && k.kind !== active) continue;
      const group = hits.filter((h) => h.kind === k.kind);
      if (!group.length) continue;
      out.push({ kind: "heading", id: k.kind, label: t.msg(k.label) });
      group.forEach((hit, i) => out.push({ kind: "hit", hit, last: i === group.length - 1 }));
    }
    return out;
  }, [search.data, active, t]);

  const waiting = search.enabled && search.isFetching && !search.data;

  const header = (
    <View style={{ paddingTop: insets.top + spacing.lg, gap: spacing.md + 2, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <IconButton icon="chevron-left" label={t("mobile.ui.goBack", "Go back")} tone="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        <View style={{ flex: 1 }}>
          <SearchField value={text} onChangeText={setText} label={t("mobile.search.fieldLabel", "Search World We Care")} placeholder={t("mobile.search.placeholder2", "Search people, places, events…")} autoFocus />
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -gutter }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: gutter }}>
        {kindsFound.length > 1 ? <Chip label={t("mobile.search.all", "All")} active={!active} onPress={() => setOnly(null)} /> : null}
        {kindsFound.length > 1
          ? kindsFound.map((k) => <Chip key={k.kind} label={t.msg(k.label)} active={active === k.kind} onPress={() => setOnly(active === k.kind ? null : k.kind)} />)
          : null}
        <CountryPicker
          value={countryId}
          onChange={setCountryId}
          renderTrigger={({ open }) => (
            <Chip label={country ? countryLabel(country, t.locale) : t("mobile.search.everywhere", "Everywhere")} emoji={country?.emojiFlag ?? "🌍"} highlight active={!!countryId} onPress={open} />
          )}
        />
        {countryId ? <Chip label={t("mobile.search.everywhere", "Everywhere")} emoji="🌍" onPress={() => setCountryId("")} /> : null}
      </ScrollView>
      {countryId ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.search.countryHint", "The country narrows places, events, live streams, campaigns, petitions and town heroes.")}
        </AppText>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "transparent" }}>
      <FlatList<Row>
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={search.enabled ? rows : []}
        keyExtractor={(r) => (r.kind === "heading" ? `h-${r.id}` : `${r.hit.kind}-${r.hit.id}`)}
        ListHeaderComponent={header}
        renderItem={({ item, index }) =>
          item.kind === "heading" ? (
            <View style={{ paddingTop: index === 0 ? spacing.xs : spacing.lg, paddingBottom: spacing.xs }}>
              <SectionHeader title={item.label} />
            </View>
          ) : item.hit.kind === "member" ? (
            <MemberRow hit={item.hit} last={item.last} isMe={item.hit.id === me?.id} following={followingIds ? followingIds.has(item.hit.id) : undefined} />
          ) : (
            <HitRow hit={item.hit} last={item.last} />
          )
        }
        ListEmptyComponent={
          !search.enabled ? (
            <EmptyState
              emoji="🔎"
              title={t("mobile.search.idleTitle", "Search the whole community")}
              message={t("mobile.search.barHintPosts", "Find people, posts, chat rooms, places, events, live streams, campaigns, petitions, town heroes and articles.")}
            />
          ) : waiting ? (
            <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </View>
          ) : search.isError ? (
            <ErrorView error={search.error} onRetry={() => search.refetch()} />
          ) : (
            <EmptyState
              emoji="🌫️"
              title={t("mobile.search.noResults", "Nothing for “{query}”", { query: search.q })}
              message={t("mobile.search.noResultsMessage", "Try a different word or a shorter search.")}
              actionLabel={t("mobile.search.clear", "Clear search")}
              onAction={() => setText("")}
            />
          )
        }
        ListFooterComponent={
          search.data?.truncated && rows.length ? (
            <AppText variant="caption" tone="muted" align="center" style={{ marginTop: spacing.lg }}>
              {t("mobile.search.truncated", "Showing the top results for each kind. Add more words to narrow it down.")}
            </AppText>
          ) : undefined
        }
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottom + spacing.xl, flexGrow: 1 }}
      />
    </View>
  );
}
