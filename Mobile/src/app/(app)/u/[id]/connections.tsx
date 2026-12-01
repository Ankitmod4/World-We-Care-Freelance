import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { usePublicProfile } from "@/features/profile";
import { PersonRow, useFollowers, useFollowing } from "@/features/social";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SegmentedControl } from "@/ui";

type Tab = "followers" | "following";

export default function ConnectionsScreen() {
  const { spacing } = useTheme();
  const a = useArea("social");
  const t = useT();
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const id = params.id ?? "";
  const [tab, setTab] = useState<Tab>(params.tab === "following" ? "following" : "followers");
  const profile = usePublicProfile(id);
  const followers = useFollowers(id);
  const following = useFollowing(id);
  const list = tab === "followers" ? followers : following;

  const p = profile.data?.profile;
  const title = profile.data?.isSelf
    ? t("mobile.social.yourPeople", "Your people 🤝")
    : p
      ? t("mobile.social.theirPeople", "{name}'s people 🤝", { name: p.displayName.split(" ")[0] ?? "" })
      : t("mobile.social.people", "People 🤝");

  return (
    <PageList
      area="social"
      title={title}
      subtitle={p ? t("mobile.social.connectionsSubtitle", "{followers} followers · {following} following", { followers: p.followerCount, following: p.followingCount }) : undefined}
      controls={
        <SegmentedControl<Tab>
          options={[
            { value: "followers", label: t("mobile.social.followers", "Followers"), count: p?.followerCount },
            { value: "following", label: t("mobile.social.following", "Following"), count: p?.followingCount },
          ]}
          value={tab}
          onChange={setTab}
          color={a.strong}
          accessibilityLabel={t("mobile.social.followersOrFollowing", "Followers or following")}
        />
      }
      data={list.data ?? []}
      keyExtractor={(u) => u.id}
      renderItem={({ item }) => (
        <PersonRow id={item.id} name={item.displayName} avatarUrl={item.avatarUrl} subtitle={item.bio} following={item.isSelf ? undefined : item.isFollowing} />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState
            emoji={tab === "followers" ? "🌱" : "👣"}
            title={tab === "followers" ? t("mobile.social.noFollowers", "No followers yet") : t("mobile.social.noFollowing", "Not following anyone yet")}
            message={tab === "followers" ? t("mobile.social.noFollowersMessage", "When people follow, they'll show up here.") : t("mobile.social.noFollowingMessage", "Find people in the members directory.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={(list.data?.length ?? 0) >= 200 ? <View style={{ height: spacing.lg }} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
