import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useCountries } from "@/features/auth";
import { useSettings } from "@/features/settings";
import { followReasonText, PersonRow, useFollowSuggestions, useMembers } from "@/features/social";
import { useArea, useTheme } from "@/theme";
import { Card, Chip, EmptyState, ErrorView, LoadingView, PageList, SearchField, SectionHeader } from "@/ui";

export default function MembersScreen() {
  const { colors, spacing } = useTheme();
  const a = useArea("social");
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
      title="Members 🤝"
      subtitle="Find people who get it."
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField value={q} onChangeText={setQ} label="Search members" placeholder="Search by name" />
          {myCountry ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Chip label="Everyone" color={a.color} activeColor={a.strong} textColor={a.text} active={!nearMe} onPress={() => setNearMe(false)} />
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
            <SectionHeader title="Who to follow ✨" />
            <Card color={a.color} tinted>
              {people.map((p, i) => (
                <View key={p.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.borderSoft } : undefined}>
                  <PersonRow id={p.id} name={p.displayName} avatarUrl={p.avatarUrl} subtitle={followReasonText(p.reason)} following={false} />
                </View>
              ))}
            </Card>
            <SectionHeader title={nearMe && myCountry ? `People in ${myCountry.name}` : "Everyone 🌍"} />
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
          meta={[item.location, `${item.followerCount} follower${item.followerCount === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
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
            title={q.trim() ? `Nobody called “${q.trim()}”` : "No members here yet"}
            message={filtered ? "Try another name or look everywhere." : "Check back soon — the community is growing."}
            color={a.color}
            actionLabel={filtered ? "Clear filters" : undefined}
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
