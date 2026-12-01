import { ActivityIndicator, View } from "react-native";
import { router, type Href } from "expo-router";
import { PostCard } from "@/features/feed";
import { ReflectionCard } from "@/features/journal";
import { ProfileCard, useJourneyStats, useMe, useMyPosts, useSidebar } from "@/features/profile";
import { alpha, areas, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorView,
  IconButton,
  ListRow,
  PageList,
  SectionHeader,
  StatTile,
  type IconName,
} from "@/ui";

const SHORTCUTS: readonly { title: string; subtitle: string; icon: IconName; color: string; href: Href }[] = [
  { title: "Journal", subtitle: "Private entries and today's reflection", icon: "menu-book", color: areas.journal.color, href: "/journal" },
  { title: "Progress", subtitle: "Streaks and badges", icon: "emoji-events", color: areas.progress.color, href: "/progress" },
  { title: "Saved", subtitle: "Posts, articles and clips you kept", icon: "bookmark-border", color: areas.saved.color, href: "/saved" },
  { title: "Members", subtitle: "Find people and who to follow", icon: "groups", color: areas.social.color, href: "/members" },
  { title: "My events", subtitle: "Events you host and are going to", icon: "event-available", color: areas.events.color, href: "/events/mine" },
  { title: "My petitions", subtitle: "Petitions you started", icon: "how-to-vote", color: areas.petitions.color, href: "/petitions/mine" },
  { title: "My campaigns", subtitle: "Submitted and supported causes", icon: "campaign", color: areas.campaigns.color, href: "/campaigns/mine" },
  { title: "Donations & payouts", subtitle: "Your giving, balance and withdrawals", icon: "volunteer-activism", color: areas.money.color, href: "/money" },
  { title: "Search", subtitle: "Members, rooms, articles, events…", icon: "search", color: areas.search.color, href: "/search" },
  { title: "Settings", subtitle: "Account, privacy and appearance", icon: "settings", color: areas.settings.color, href: "/settings" },
];

export default function MyProfileScreen() {
  const { colors, spacing } = useTheme();
  const a = useArea("profile");
  const me = useMe();
  const stats = useJourneyStats();
  const sidebar = useSidebar();
  const posts = useMyPosts();

  if (!me) return null;

  const s = stats.data;
  const top = sidebar.data?.topStreak;
  const badges = sidebar.data?.badges ?? [];

  const intro = (
    <View style={{ gap: spacing.xl }}>
      <ProfileCard
        name={me.displayName}
        avatarUrl={me.avatarUrl}
        coverUrl={me.coverUrl}
        bio={me.bio}
        location={me.location}
        createdAt={me.createdAt}
        actions={
          <>
            <Button title="Edit profile" icon="edit" variant="secondary" size="sm" color={a.color} onPress={() => router.push("/profile-edit")} />
            <Button title="Members" icon="person-add-alt" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push("/members")} />
          </>
        }
      />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="✍️" value={s?.posts ?? "–"} label="Posts" color={a.color} />
        <StatTile emoji="💬" value={s?.replies ?? "–"} label="Replies" color={a.color} />
        <StatTile emoji="🏠" value={s?.rooms ?? "–"} label="Rooms" color={a.color} />
        <StatTile
          emoji="🤝"
          value={s?.followers ?? "–"}
          label="Followers"
          color={areas.social.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: me.id, tab: "followers" } })}
        />
        <StatTile
          emoji="👣"
          value={s?.following ?? "–"}
          label="Following"
          color={areas.social.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: me.id, tab: "following" } })}
        />
        <StatTile emoji="🔖" value={s?.saved ?? "–"} label="Saved" color={areas.saved.color} onPress={() => router.push("/saved")} />
      </View>

      {top || badges.length ? (
        <Card onPress={() => router.push("/progress")} accessibilityLabel="Your progress" color={areas.progress.color} tinted>
          {top ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <AppText style={{ fontSize: 30, lineHeight: 36 }}>{top.emoji}</AppText>
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle">
                  {top.days} {top.unit}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {top.label ?? top.name} · your longest streak
                </AppText>
              </View>
            </View>
          ) : null}
          {badges.length ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              {badges.map((b) => (
                <View
                  key={b.slug}
                  accessibilityLabel={b.name}
                  style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: alpha(areas.progress.color, "1F") }}
                >
                  <AppText style={{ fontSize: 17, lineHeight: 22 }}>{b.emoji}</AppText>
                </View>
              ))}
              <AppText variant="caption" tone="muted" style={{ marginLeft: spacing.xs }}>
                {sidebar.data?.badgeCount ?? badges.length} badge{(sidebar.data?.badgeCount ?? badges.length) === 1 ? "" : "s"}
              </AppText>
            </View>
          ) : null}
        </Card>
      ) : null}

      <ReflectionCard />

      <Card padding={spacing.sm}>
        {SHORTCUTS.map((sc, i) => (
          <View key={sc.title} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.borderSoft } : undefined}>
            <ListRow title={sc.title} subtitle={sc.subtitle} icon={sc.icon} color={sc.color} onPress={() => router.push(sc.href)} />
          </View>
        ))}
      </Card>

      <SectionHeader title="Your posts ✍️" />
    </View>
  );

  return (
    <PageList
      area="profile"
      title="Your profile 🙂"
      subtitle={s ? `Member since ${new Date(s.memberSince).getFullYear()}` : undefined}
      back={false}
      right={<IconButton icon="settings" label="Settings" tone="glass" onPress={() => router.push("/settings")} />}
      intro={intro}
      data={posts.posts}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PostCard post={item} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        posts.isPending ? (
          <ActivityIndicator color={a.color} style={{ margin: spacing.xl }} />
        ) : posts.isError ? (
          <ErrorView error={posts.error} onRetry={() => posts.refetch()} />
        ) : (
          <EmptyState
            emoji="🌱"
            title="No posts yet"
            message="When you share something on the feed, it shows up here."
            color={a.color}
            actionLabel="Go to the feed"
            onAction={() => router.push("/")}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
      }}
      ListFooterComponent={posts.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={posts.isRefetching && !posts.isFetchingNextPage}
      onRefresh={() => {
        void posts.refetch();
        void stats.refetch();
        void sidebar.refetch();
      }}
    />
  );
}
