import { View } from "react-native";
import { router, type Href } from "expo-router";
import { PostCard } from "@/features/feed";
import { ReflectionCard } from "@/features/journal";
import { msg, useT, type Msg } from "@/lib/i18n";
import { ProfileCard, useJourneyStats, useMe, useMyPosts, useSidebar } from "@/features/profile";
import { badgeText, streakText } from "@/features/progress";
import { alpha, areas, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Emoji,
  EmptyState,
  ErrorView,
  IconButton,
  ListRow,
  LoadingMore,
  LoadingView,
  PageList,
  SectionHeader,
  StatTile,
  type IconName,
} from "@/ui";

const SHORTCUTS: readonly { title: Msg; subtitle: Msg; icon: IconName; color: string; href: Href }[] = [
  { title: msg("mobile.profile.journal", "Journal"), subtitle: msg("mobile.profile.journalHint", "Private entries and today's reflection"), icon: "menu-book", color: areas.journal.color, href: "/journal" },
  { title: msg("mobile.profile.progress", "Progress"), subtitle: msg("mobile.profile.progressHint", "Streaks and badges"), icon: "emoji-events", color: areas.progress.color, href: "/progress" },
  { title: msg("mobile.profile.savedLink", "Saved"), subtitle: msg("mobile.profile.savedHint", "Posts, articles and clips you kept"), icon: "bookmark-border", color: areas.saved.color, href: "/saved" },
  { title: msg("mobile.profile.members", "Members"), subtitle: msg("mobile.profile.membersHint", "Find people and who to follow"), icon: "groups", color: areas.social.color, href: "/members" },
  { title: msg("mobile.profile.submissions", "My submissions"), subtitle: msg("mobile.profile.submissionsHint", "Edit or withdraw what you've sent in"), icon: "edit-note", color: areas.profile.color, href: "/submissions" },
  { title: msg("mobile.profile.myEvents", "My events"), subtitle: msg("mobile.profile.myEventsHint", "Events you host and are going to"), icon: "event-available", color: areas.events.color, href: "/events/mine" },
  { title: msg("mobile.profile.myPetitions", "My petitions"), subtitle: msg("mobile.profile.myPetitionsHint", "Petitions you started"), icon: "how-to-vote", color: areas.petitions.color, href: "/petitions/mine" },
  { title: msg("mobile.profile.myCampaigns", "My campaigns"), subtitle: msg("mobile.profile.myCampaignsHint", "Submitted and supported causes"), icon: "campaign", color: areas.campaigns.color, href: "/campaigns/mine" },
  { title: msg("mobile.profile.money", "Donations & payouts"), subtitle: msg("mobile.profile.moneyHint", "Your giving, balance and withdrawals"), icon: "volunteer-activism", color: areas.money.color, href: "/money" },
  { title: msg("mobile.profile.search", "Search"), subtitle: msg("mobile.profile.searchHint", "Members, rooms, articles, events…"), icon: "search", color: areas.search.color, href: "/search" },
  { title: msg("mobile.profile.settings", "Settings"), subtitle: msg("mobile.profile.settingsHint", "Account, privacy and appearance"), icon: "settings", color: areas.settings.color, href: "/settings" },
];

export default function MyProfileScreen() {
  const { colors, spacing } = useTheme();
  const a = useArea("profile");
  const t = useT();
  const me = useMe();
  const stats = useJourneyStats();
  const sidebar = useSidebar();
  const posts = useMyPosts();

  if (!me) return null;

  const s = stats.data;
  const top = sidebar.data?.topStreak;
  const badges = sidebar.data?.badges ?? [];
  const rooms = sidebar.data?.rooms ?? [];
  const topText = top ? streakText(top, t) : null;
  const n = (v: number | undefined) => (v === undefined ? "–" : t.number(v));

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
            <Button title={t("mobile.profile.editProfile", "Edit profile")} icon="edit" variant="secondary" size="sm" color={a.color} onPress={() => router.push("/profile-edit")} />
            <Button title={t("mobile.profile.members", "Members")} icon="person-add-alt" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push("/members")} />
          </>
        }
      />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="✍️" value={n(s?.posts)} label={t.plural("mobile.profile.statPostsLabel", s?.posts ?? 0, { one: "Post", other: "Posts" })} color={a.color} />
        <StatTile emoji="💬" value={n(s?.replies)} label={t.plural("mobile.profile.statRepliesLabel", s?.replies ?? 0, { one: "Reply", other: "Replies" })} color={a.color} />
        <StatTile emoji="🏠" value={n(s?.rooms)} label={t.plural("mobile.profile.statRoomsLabel", s?.rooms ?? 0, { one: "Room", other: "Rooms" })} color={a.color} />
        <StatTile
          emoji="🤝"
          value={n(s?.followers)}
          label={t.plural("mobile.profile.statFollowersLabel", s?.followers ?? 0, { one: "Follower", other: "Followers" })}
          color={areas.social.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: me.id, tab: "followers" } })}
        />
        <StatTile
          emoji="👣"
          value={n(s?.following)}
          label={t("mobile.profile.statFollowing", "Following")}
          color={areas.social.color}
          onPress={() => router.push({ pathname: "/u/[id]/connections", params: { id: me.id, tab: "following" } })}
        />
        <StatTile emoji="🔖" value={n(s?.saved)} label={t("mobile.profile.statSaved", "Saved")} color={areas.saved.color} onPress={() => router.push("/saved")} />
      </View>

      {top || badges.length ? (
        <Card onPress={() => router.push("/progress")} accessibilityLabel={t("mobile.profile.yourProgress", "Your progress")} color={areas.progress.color} tinted>
          {top && topText ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <Emoji size={30}>{top.emoji}</Emoji>
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle">
                  {t("mobile.profile.streakDays", "{days} {unit}", { days: t.number(top.days), unit: topText.unit })}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {t("mobile.profile.longestStreak", "{name} · your longest streak", { name: topText.name })}
                </AppText>
              </View>
            </View>
          ) : null}
          {badges.length ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              {badges.map((b) => (
                <View
                  key={b.slug}
                  accessible
                  accessibilityLabel={badgeText(b, t).name}
                  style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: alpha(areas.progress.color, "1F") }}
                >
                  <Emoji size={17}>{b.emoji}</Emoji>
                </View>
              ))}
              <AppText variant="caption" tone="muted" style={{ marginLeft: spacing.xs }}>
                {t.plural("mobile.profile.badgeCount", sidebar.data?.badgeCount ?? badges.length, { one: "{count} badge", other: "{count} badges" })}
              </AppText>
            </View>
          ) : null}
        </Card>
      ) : null}

      {rooms.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader emoji="💬"
            title={t("mobile.profile.yourRooms", "Your rooms")}
            actionLabel={t("mobile.profile.allRooms", "All rooms")}
            onAction={() => router.push("/chatrooms")}
          />
          <Card padding={spacing.sm}>
            {rooms.map((r, i) => (
              <View key={r.id} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.borderSoft } : undefined}>
                <ListRow
                  title={r.name}
                  leading={
                    <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: alpha(areas.chat.color, "1F") }}>
                      <Emoji size={18}>{r.emoji ?? "💬"}</Emoji>
                    </View>
                  }
                  trailing={
                    r.unread > 0 ? (
                      <View
                        accessibilityLabel={t.plural("mobile.profile.roomUnread", r.unread, { one: "{count} unread", other: "{count} unread" })}
                        style={{ minWidth: 24, paddingHorizontal: spacing.xs, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: areas.chat.strong }}
                      >
                        <AppText variant="caption" style={{ color: colors.onBrand, fontWeight: "700" }}>
                          {r.unread > 99 ? "99+" : t.number(r.unread)}
                        </AppText>
                      </View>
                    ) : undefined
                  }
                  onPress={() => router.push({ pathname: "/chatrooms/[slug]", params: { slug: r.slug } })}
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <ReflectionCard />

      <Card padding={spacing.sm}>
        {SHORTCUTS.map((sc, i) => (
          <View key={sc.title.key} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.borderSoft } : undefined}>
            <ListRow title={t.msg(sc.title)} subtitle={t.msg(sc.subtitle)} icon={sc.icon} color={sc.color} onPress={() => router.push(sc.href)} />
          </View>
        ))}
      </Card>

      <SectionHeader emoji="✍️" title={t("mobile.profile.yourPosts", "Your posts")} />
    </View>
  );

  return (
    <PageList
      area="profile"
      title={t("mobile.profile.title", "Your profile")}
      subtitle={s ? t("mobile.profile.memberSinceYear", "Member since {year}", { year: new Date(s.memberSince).getFullYear() }) : undefined}
      back={false}
      right={<IconButton icon="settings" label={t("mobile.profile.settings", "Settings")} tone="glass" onPress={() => router.push("/settings")} />}
      intro={intro}
      data={posts.posts}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PostCard post={item} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        posts.isPending ? (
          <LoadingView />
        ) : posts.isError ? (
          <ErrorView error={posts.error} onRetry={() => posts.refetch()} />
        ) : (
          <EmptyState
            emoji="🌱"
            title={t("mobile.profile.noPosts", "No posts yet")}
            message={t("mobile.profile.noPostsMessage", "When you share something on the feed, it shows up here.")}
            color={a.color}
            actionLabel={t("mobile.profile.writeFirstPost", "Write your first post")}
            onAction={() => router.push("/post/new")}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
      }}
      ListFooterComponent={posts.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={posts.isRefetching && !posts.isFetchingNextPage}
      onRefresh={() => {
        void posts.refetch();
        void stats.refetch();
        void sidebar.refetch();
      }}
    />
  );
}
