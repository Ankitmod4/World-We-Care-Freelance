import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useCountries } from "@/features/auth";
import { useSettings } from "@/features/settings";
import { followReasonText, PersonRow, useFollowSuggestions, useMembers } from "@/features/social";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { Card, Chip, EmptyState, ErrorView, LoadingView, PageList, SearchField, SectionHeader } from "@/ui";

export default function MembersScreen() {
  const { colors, spacing } = useTheme();
  const a = useArea("social");
  const t = useT();
  const [q, setQ] = useState("");
  const [nearMe, setNearMe] = useState(false);
  const settings = useSettings();
  const countries = useCountries();
  const myCountryId = settings.data?.settings.countryId ?? null;
  const myCountry = countries.data?.find((c) => c.id === myCountryId);
  const members = useMembers(q.trim(), nearMe && myCountryId ? myCountryId : "");
  const suggestions = useFollowSuggestions();

  const filtered = q.trim().length > 0 || nearMe;
  const people = suggestions.data ?? [];

  return (
    <PageList
      area="social"
      title={t("mobile.social.membersTitle", "Members 🤝")}
      subtitle={t("mobile.social.membersSubtitle", "Find people who get it.")}
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.social.searchMembers", "Search members")} placeholder={t("mobile.social.searchByName", "Search by name")} />
          {myCountry ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Chip label={t("mobile.social.everyone", "Everyone")} color={a.color} activeColor={a.strong} textColor={a.text} active={!nearMe} onPress={() => setNearMe(false)} />
              <Chip
                label={myCountry.name}
                emoji={myCountry.emojiFlag ?? "📍"}
                color={a.color}
                activeColor={a.strong}
                textColor={a.text}
                active={nearMe}
                onPress={() => setNearMe(true)}
              />
            </View>
          ) : null}
        </View>
      }
      intro={
        !filtered && people.length ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader title={t("mobile.social.whoToFollow", "Who to follow ✨")} />
            <Card color={a.color} tinted>
              {people.map((p, i) => (
                <View key={p.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.borderSoft } : undefined}>
                  <PersonRow id={p.id} name={p.displayName} avatarUrl={p.avatarUrl} subtitle={followReasonText(p.reason, t)} following={false} />
                </View>
              ))}
            </Card>
            <SectionHeader title={nearMe && myCountry ? t("mobile.social.peopleIn", "People in {country}", { country: myCountry.name }) : t("mobile.social.everyoneHeading", "Everyone 🌍")} />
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
          meta={[item.location, t.plural("mobile.social.followerCount", item.followerCount, { one: "{count} follower", other: "{count} followers" })].filter(Boolean).join(" · ")}
          following={item.isFollowing}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.borderSoft }} />}
      ListEmptyComponent={
        members.isPending ? (
          <LoadingView />
        ) : members.isError ? (
          <ErrorView error={members.error} onRetry={() => members.refetch()} />
        ) : (
          <EmptyState
            emoji="🔍"
            title={q.trim() ? t("mobile.social.nobodyCalled", "Nobody called “{query}”", { query: q.trim() }) : t("mobile.social.noMembers", "No members here yet")}
            message={filtered ? t("mobile.social.noMembersFiltered", "Try another name or look everywhere.") : t("mobile.social.noMembersMessage", "Check back soon — the community is growing.")}
            color={a.color}
            actionLabel={filtered ? t("mobile.social.clearFilters", "Clear filters") : undefined}
            onAction={
              filtered
                ? () => {
                    setQ("");
                    setNearMe(false);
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
      ListFooterComponent={members.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={members.isRefetching && !members.isFetchingNextPage}
      onRefresh={() => {
        void members.refetch();
        void suggestions.refetch();
      }}
    />
  );
}
