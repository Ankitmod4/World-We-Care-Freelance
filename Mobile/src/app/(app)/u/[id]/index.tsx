import { ActivityIndicator, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { PostCard } from "@/features/feed";
import { ProfileCard, usePublicPosts, usePublicProfile } from "@/features/profile";
import { DonateButton } from "@/features/money";
import { badgeText, streakText } from "@/features/progress";
import { FollowButton, useBlock } from "@/features/social";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, areas, useArea, useTheme } from "@/theme";
import { AppText, Emoji, Button, Card, EmptyState, ErrorView, LoadingView, PageList, SectionHeader, StatTile, StatusPill, toast } from "@/ui";

export default function PublicProfileScreen() {
  const { spacing, radius } = useTheme();
  const a = useArea("social");
  const t = useT();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const profile = usePublicProfile(id);
  const posts = usePublicPosts(id);
  const block = useBlock();
  // Follow / block state comes with the profile (GET /api/user/u/[id]).
  const isFollowing = profile.data?.isFollowing ?? false;
  const isBlocked = profile.data?.blockedByMe ?? false;
  const followsYou = profile.data?.followsYou ?? false;
  const streaks = profile.data?.streaks ?? [];
  const badges = profile.data?.badges ?? [];

  if (profile.data?.isSelf) return <Redirect href="/profile" />;

  const p = profile.data?.profile;
  const notFound = isApiError(profile.error) && profile.error.status === 404;

  const toggleBlock = async () => {
    if (!p) return;
    const blocking = !isBlocked;
    const ok = await confirmAction(
      blocking
        ? {
            title: t("mobile.social.blockConfirmTitle", "Block {name}?", { name: p.displayName }),
            message: t("mobile.social.blockConfirmMessage", "You won't see each other's posts or messages, and any follows between you are removed."),
            confirmText: t("mobile.social.block", "Block"),
            destructive: true,
          }
        : {
            title: t("mobile.social.unblockConfirmTitle", "Unblock {name}?", { name: p.displayName }),
            message: t("mobile.social.unblockConfirmMessage", "Follows aren't restored — you can follow again yourself."),
            confirmText: t("mobile.social.unblock", "Unblock"),
          },
    );
    if (!ok) return;
    block.mutate(
      { userId: p.id, block: blocking },
      {
        onSuccess: () => toast(blocking ? t("mobile.social.blockedToast", "{name} is blocked.", { name: p.displayName }) : t("mobile.social.unblockedToast", "{name} is unblocked.", { name: p.displayName }), "success"),
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );
  };

  if (profile.isPending) return <LoadingView />;
  if (!p) {
    return (
      <PageList
        area="social"
        title={t("mobile.social.memberTitle", "Member 🙂")}
        data={[]}
        renderItem={() => null}
        ListEmptyComponent={
          notFound ? (
            <EmptyState emoji="🔍" title={t("mobile.social.unavailableTitle", "This member isn't available")} message={t("mobile.social.unavailableMessage", "The account may have been closed or paused.")} color={a.color} actionLabel={t("mobile.social.goBack", "Go back")} onAction={() => router.back()} />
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
            <Button title={t("mobile.social.unblock", "Unblock")} icon="lock-open" variant="secondary" size="sm" color={a.color} onPress={() => void toggleBlock()} disabled={block.isPending} />
          ) : (
            <>
              <FollowButton userId={p.id} name={p.displayName} following={isFollowing} />
              <Button
                title={t("mobile.social.message", "Message")}
                icon="chat-bubble-outline"
                variant="secondary"
                size="sm"
                color={areas.messages.color}
                accessibilityLabel={t("mobile.social.messageA11y", "Message {name}", { name: p.displayName })}
                onPress={() => router.push({ pathname: "/messages/[userId]", params: { userId: p.id, name: p.displayName } })}
              />
              {/* Hides itself while donations are off (admin switch / no Stripe key). isSelf already redirected. */}
              <DonateButton kind="member" id={p.id} name={p.displayName} variant="tonal" />
              <Button title={t("mobile.social.block", "Block")} icon="block" variant="danger" size="sm" onPress={() => void toggleBlock()} disabled={block.isPending} />
            </>
          )
        }
      />
      {followsYou && !isBlocked ? (
        <View style={{ flexDirection: "row" }} accessibilityLabel={t("mobile.social.followsYouA11y", "{name} follows you", { name: p.displayName })}>
          <StatusPill label={t("mobile.social.followsYou", "Follows you")} color={a.strong} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="✍️" value={t.number(p.postCount)} label={t.plural("mobile.social.statPostsLabel", p.postCount, { one: "Post", other: "Posts" })} color={areas.profile.color} />
        <StatTile emoji="🏠" value={t.number(p.roomCount)} label={t.plural("mobile.social.statRoomsLabel", p.roomCount, { one: "Room", other: "Rooms" })} color={areas.profile.color} />
        <StatTile
          emoji="🤝"
          value={t.number(p.followerCount)}
          label={t.plural("mobile.social.followersLabel", p.followerCount, { one: "Follower", other: "Followers" })}
          color={a.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "followers" } })}
        />
        <StatTile
          emoji="👣"
          value={t.number(p.followingCount)}
          label={t("mobile.social.following", "Following")}
          color={a.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "following" } })}
        />
      </View>
      {streaks.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.social.streaks", "Streaks 🔥")} />
          <Card color={areas.progress.color} tinted>
            {streaks.map((st) => {
              const text = streakText(st, t);
              const daysLine = t("mobile.profile.streakDays", "{days} {unit}", { days: t.number(st.days), unit: text.unit });
              return (
              <View
                key={st.id}
                accessible
                accessibilityLabel={`${text.name}: ${daysLine}`}
                style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}
              >
                <Emoji size="lg">{st.emoji}</Emoji>
                <View style={{ flex: 1 }}>
                  <AppText variant="cardTitle">{daysLine}</AppText>
                  <AppText variant="caption" tone="muted" numberOfLines={1}>
                    {text.name}
                    {st.bestDays > st.days ? t("mobile.social.bestStreak", " · best {days}", { days: t.number(st.bestDays) }) : ""}
                  </AppText>
                </View>
              </View>
              );
            })}
          </Card>
        </View>
      ) : null}
      {badges.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.social.badges", "Badges 🏅 · {count}", { count: t.number(badges.length) })} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {badges.map((b) => (
              <View
                key={b.slug}
                accessible
                accessibilityLabel={t("mobile.social.badgeA11y", "{name} badge. {description}", { name: badgeText(b, t).name, description: badgeText(b, t).description })}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.xs,
                  minHeight: 44,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.lg,
                  backgroundColor: alpha(areas.progress.color, "1F"),
                }}
              >
                <Emoji size={18}>{b.emoji}</Emoji>
                <AppText variant="label">{badgeText(b, t).name}</AppText>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <SectionHeader title={t("mobile.social.theirPosts", "{name}'s posts ✍️", { name: p.displayName.split(" ")[0] ?? "" })} />
    </View>
  );

  return (
    <PageList
      area="social"
      title={p.displayName}
      subtitle={t.plural("mobile.social.followerCount", p.followerCount, { one: "{count} follower", other: "{count} followers" })}
      intro={intro}
      data={isBlocked ? [] : posts.posts}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => <PostCard post={item} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        isBlocked ? (
          <EmptyState emoji="🚫" title={t("mobile.social.blockedTitle", "You've blocked this member")} message={t("mobile.social.blockedMessage", "Unblock them to see their posts again.")} color={a.color} />
        ) : posts.isPending ? (
          <ActivityIndicator color={a.color} style={{ margin: spacing.xl }} />
        ) : posts.isError ? (
          <ErrorView error={posts.error} onRetry={() => posts.refetch()} />
        ) : (
          <EmptyState emoji="🌱" title={t("mobile.social.noPosts", "No posts yet")} message={t("mobile.social.noPostsMessage", "{name} hasn't shared anything publicly.", { name: p.displayName })} color={a.color} />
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
