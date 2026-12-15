import { useState } from "react";
import { View } from "react-native";
import { CountryPicker, useCountries } from "@/features/auth";
import { countryLabel } from "@/features/places/format";
import { useDebounced } from "@/features/search";
import { useSettings } from "@/features/settings";
import { followReasonText, PersonRow, useFollowSuggestions, useMembers } from "@/features/social";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Card, Chip, EmptyState, ErrorView, LoadingMore, PageList, SearchField, SectionHeader, SkeletonRow } from "@/ui";

export default function MembersScreen() {
  const { colors, spacing, scheme } = useTheme();
  const hairline = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;
  const t = useT();
  const [q, setQ] = useState("");
  // "" = everyone; otherwise a country id (GET /api/user/members?country=).
  const [country, setCountry] = useState("");
  const settings = useSettings();
  const countries = useCountries();
  const myCountryId = settings.data?.settings.countryId ?? null;
  const myCountry = countries.data?.find((c) => c.id === myCountryId);
  const chosenCountry = countries.data?.find((c) => c.id === country);
  const nearMe = !!country && country === myCountryId;
  // Debounced: typing reloads from the start once the user pauses.
  const debouncedQ = useDebounced(q.trim(), 300);
  const members = useMembers(debouncedQ, country);
  const suggestions = useFollowSuggestions();

  const filtered = q.trim().length > 0 || !!country;
  const people = suggestions.data ?? [];

  return (
    <PageList
      area="social"
      title={t("mobile.social.membersTitle", "Members")}
      subtitle={t("mobile.social.membersSubtitle", "Find people who get it.")}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.social.searchMembers", "Search members")} placeholder={t("mobile.social.searchByName", "Search by name")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Chip label={t("mobile.social.everyone", "Everyone")} active={!country} onPress={() => setCountry("")} />
            {myCountry ? (
              <Chip
                label={countryLabel(myCountry, t.locale)}
                emoji={myCountry.emojiFlag ?? "📍"}
                active={nearMe}
                onPress={() => setCountry(myCountry.id)}
              />
            ) : null}
            <CountryPicker
              value={country}
              onChange={setCountry}
              renderTrigger={({ open }) => (
                <Chip
                  label={chosenCountry && !nearMe ? countryLabel(chosenCountry, t.locale) : t("mobile.social.otherCountry", "Other country…")}
                  emoji={chosenCountry && !nearMe ? (chosenCountry.emojiFlag ?? "📍") : "🌍"}
                  active={!!country && !nearMe}
                  onPress={open}
                />
              )}
            />
          </View>
        </View>
      }
      intro={
        !filtered && people.length ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader title={t("mobile.social.whoToFollow", "Who might inspire you")} />
            <Card padding={spacing.lg} style={{ paddingVertical: spacing.xs, gap: 0 }}>
              {people.map((p, i) => (
                <View key={p.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: hairline } : undefined}>
                  <PersonRow id={p.id} name={p.displayName} avatarUrl={p.avatarUrl} subtitle={followReasonText(p.reason, t)} following={false} />
                </View>
              ))}
            </Card>
            <View style={{ paddingTop: spacing.sm }}>
              <SectionHeader title={t("mobile.social.everyoneHeading", "Everyone")} />
            </View>
          </View>
        ) : null
      }
      data={members.members}
      keyExtractor={(m) => m.id}
      renderItem={({ item }) => (
        <PersonRow
          id={item.id}
          name={item.displayName}
          avatarUrl={item.avatarUrl}
          subtitle={item.bio}
          meta={[item.location, t.plural("mobile.social.followerCount", item.followerCount, { one: "{count} inspired", other: "{count} inspired" })].filter(Boolean).join(" · ")}
          following={item.isFollowing}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: hairline }} />}
      ListEmptyComponent={
        members.isPending ? (
          <View style={{ gap: spacing.md }}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : members.isError ? (
          <ErrorView error={members.error} onRetry={() => members.refetch()} />
        ) : (
          <EmptyState
            emoji="🔍"
            title={q.trim() ? t("mobile.social.nobodyCalled", "Nobody called “{query}”", { query: q.trim() }) : t("mobile.social.noMembers", "No members here yet")}
            message={filtered ? t("mobile.social.noMembersFiltered", "Try another name or look everywhere.") : t("mobile.social.noMembersMessage", "Check back soon — the community is growing.")}
            actionLabel={filtered ? t("mobile.social.clearFilters", "Clear filters") : undefined}
            onAction={
              filtered
                ? () => {
                    setQ("");
                    setCountry("");
                  }
                : undefined
            }
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (members.hasNextPage && !members.isFetchingNextPage) void members.fetchNextPage();
      }}
      ListFooterComponent={members.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={members.isRefetching && !members.isFetchingNextPage}
      onRefresh={() => {
        void members.refetch();
        void suggestions.refetch();
      }}
    />
  );
}
