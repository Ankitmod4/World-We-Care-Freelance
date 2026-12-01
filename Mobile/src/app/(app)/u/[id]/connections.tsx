import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { usePublicProfile } from "@/features/profile";
import { PersonRow, useFollowers, useFollowing } from "@/features/social";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SegmentedControl } from "@/ui";

type Tab = "followers" | "following";

export default function ConnectionsScreen() {
  const { spacing } = useTheme();
  const a = useArea("social");
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const id = params.id ?? "";
  const [tab, setTab] = useState<Tab>(params.tab === "following" ? "following" : "followers");
  const profile = usePublicProfile(id);
  const followers = useFollowers(id);
  const following = useFollowing(id);
  const list = tab === "followers" ? followers : following;

  const p = profile.data?.profile;
  const name = profile.data?.isSelf ? "Your" : p ? `${p.displayName.split(" ")[0]}'s` : "";

  return (
    <PageList
      area="social"
      title={`${name ? `${name} ` : ""}people 🤝`.trim()}
      subtitle={p ? `${p.followerCount} followers · ${p.followingCount} following` : undefined}
      controls={
        <SegmentedControl<Tab>
          options={[
            { value: "followers", label: "Followers", count: p?.followerCount },
            { value: "following", label: "Following", count: p?.followingCount },
          ]}
          value={tab}
          onChange={setTab}
          color={a.strong}
          accessibilityLabel="Followers or following"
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
            title={tab === "followers" ? "No followers yet" : "Not following anyone yet"}
            message={tab === "followers" ? "When people follow, they'll show up here." : "Find people in the members directory."}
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
