import { ActivityIndicator, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { PostCard } from "@/features/feed";
import { ProfileCard, usePublicPosts, usePublicProfile } from "@/features/profile";
import { FollowButton, useBlock, useIsBlocked, useIsFollowing } from "@/features/social";
import { errorMessage, isApiError } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { areas, useArea, useTheme } from "@/theme";
import { Button, EmptyState, ErrorView, LoadingView, PageList, SectionHeader, StatTile, toast } from "@/ui";

export default function PublicProfileScreen() {
  const { spacing } = useTheme();
  const a = useArea("social");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const profile = usePublicProfile(id);
  const posts = usePublicPosts(id);
  const isFollowing = useIsFollowing(id);
  const isBlocked = useIsBlocked(id);
  const block = useBlock();

  if (profile.data?.isSelf) return <Redirect href="/profile" />;

  const p = profile.data?.profile;
  const notFound = isApiError(profile.error) && profile.error.status === 404;

  const toggleBlock = async () => {
    if (!p) return;
    const blocking = !isBlocked;
    const ok = await confirmAction(
      blocking
        ? {
            title: `Block ${p.displayName}?`,
            message: "You won't see each other's posts or messages, and any follows between you are removed.",
            confirmText: "Block",
            destructive: true,
          }
        : { title: `Unblock ${p.displayName}?`, message: "Follows aren't restored — you can follow again yourself.", confirmText: "Unblock" },
    );
    if (!ok) return;
    block.mutate(
      { userId: p.id, block: blocking },
      {
        onSuccess: () => toast(blocking ? `${p.displayName} is blocked.` : `${p.displayName} is unblocked.`, "success"),
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );
  };

  if (profile.isPending) return <LoadingView />;
  if (!p) {
    return (
      <PageList
        area="social"
        title="Member 🙂"
        data={[]}
        renderItem={() => null}
        ListEmptyComponent={
          notFound ? (
            <EmptyState emoji="🔍" title="This member isn't available" message="The account may have been closed or paused." color={a.color} actionLabel="Go back" onAction={() => router.back()} />
          ) : (
            <ErrorView error={profile.error} onRetry={() => profile.refetch()} />
          )
        }
      />
    );
  }

  const intro = (
    <View style={{ gap: spacing.xl }}>
      <ProfileCard
        name={p.displayName}
        avatarUrl={p.avatarUrl}
        coverUrl={p.coverUrl}
        bio={p.bio}
        location={p.location}
        createdAt={p.createdAt}
        actions={
          isBlocked ? (
            <Button title="Unblock" icon="lock-open" variant="secondary" size="sm" color={a.color} onPress={() => void toggleBlock()} disabled={block.isPending} />
          ) : (
            <>
              {isFollowing !== undefined ? <FollowButton userId={p.id} name={p.displayName} following={isFollowing} /> : null}
              <Button
                title="Message"
                icon="chat-bubble-outline"
                variant="secondary"
                size="sm"
                color={areas.messages.color}
                accessibilityLabel={`Message ${p.displayName}`}
                onPress={() => router.push({ pathname: "/messages/[userId]", params: { userId: p.id, name: p.displayName } })}
              />
              <Button title="Block" icon="block" variant="danger" size="sm" onPress={() => void toggleBlock()} disabled={block.isPending} />
            </>
          )
        }
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="✍️" value={p.postCount} label="Posts" color={areas.profile.color} />
        <StatTile emoji="🏠" value={p.roomCount} label="Rooms" color={areas.profile.color} />
        <StatTile
          emoji="🤝"
          value={p.followerCount}
          label="Followers"
          color={a.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "followers" } })}
        />
        <StatTile
          emoji="👣"
          value={p.followingCount}
          label="Following"
          color={a.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "following" } })}
        />
      </View>
      <SectionHeader title={`${p.displayName.split(" ")[0]}'s posts ✍️`} />
    </View>
  );

  return (
    <PageList
      area="social"
      title={p.displayName}
      subtitle={`${p.followerCount} follower${p.followerCount === 1 ? "" : "s"}`}
      intro={intro}
      data={isBlocked ? [] : posts.posts}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => <PostCard post={item} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        isBlocked ? (
          <EmptyState emoji="🚫" title="You've blocked this member" message="Unblock them to see their posts again." color={a.color} />
        ) : posts.isPending ? (
          <ActivityIndicator color={a.color} style={{ margin: spacing.xl }} />
        ) : posts.isError ? (
          <ErrorView error={posts.error} onRetry={() => posts.refetch()} />
        ) : (
          <EmptyState emoji="🌱" title="No posts yet" message={`${p.displayName} hasn't shared anything publicly.`} color={a.color} />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
      }}
      ListFooterComponent={posts.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={profile.isRefetching}
      onRefresh={() => {
        void profile.refetch();
        void posts.refetch();
      }}
    />
  );
}
