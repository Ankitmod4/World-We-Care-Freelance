/**
 * A member's profile. Your own (cover photo, Edit profile, stat grid, your
 * streak, rooms and posts), someone else's (Follow, public streaks, posts), or
 * someone you've blocked (just Unblock).
 */
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { PostCard } from "@/features/feed";
import { ActionSheet } from "@/features/feed/components/ActionSheet";
import { sendReport } from "@/features/feed/components/ReportButton";
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import { DonateButton } from "@/features/money";
import {
  BigFollowButton,
  ProfileCover,
  ProfileStats,
  ProfileTopBar,
  StreakCard,
  useCompact,
  useJourneyStats,
  useMe,
  useMyPosts,
  usePublicPosts,
  usePublicProfile,
  useSidebar,
} from "@/features/profile";
import { TeacherOnProfile } from "@/features/education";
import { CavalryOnProfile } from "@/features/cavalry/components/CavalryOnProfile";
import { PrivateProfileNotice } from "@/features/privacy";
import { badgeText, progressApi, streakText } from "@/features/progress";
import { useConfirmBlock } from "@/features/social";
import { isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Button,
  Card,
  Emoji,
  EmptyState,
  ErrorView,
  GroupHeading,
  IconButton,
  ListRow,
  LoadingMore,
  LoadingView,
  PullRefresh,
  SectionHeader,
  StatusPill,
  useBottomSpace,
  useCardLook,
  usePageGutter,
} from "@/ui";
import type { Account } from "@/types/api-types";

type Badge = { slug: string; name: string; emoji: string; description?: string | null };

function Badges({ badges }: { badges: Badge[] }) {
  const { spacing, radius, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  if (!badges.length) return null;
  return (
    <View style={{ gap: spacing.sm + 2 }}>
      <GroupHeading label={t("mobile.social.badgesLabel", "Badges")} count={badges.length} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {badges.map((b) => {
          const text = badgeText(b, t);
          return (
            <View
              key={b.slug}
              accessible
              accessibilityLabel={text.description ? t("mobile.social.badgeA11y", "{name} badge. {description}", { name: text.name, description: text.description }) : text.name}
              style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.xs + 2, minHeight: 36, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill }]}
            >
              <Emoji size={15} color={gold}>
                {b.emoji}
              </Emoji>
              <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "500" }}>{text.name}</AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Your rooms, from the old profile tab (unread counts as gold bubbles). */
function Rooms({ rooms }: { rooms: Account.AccountSidebarResponse["rooms"] }) {
  const { spacing, gold, colors, scheme } = useTheme();
  const t = useT();
  if (!rooms.length) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title={t("mobile.profile.yourRooms", "Your rooms")} actionLabel={t("mobile.profile.allRooms", "All rooms")} onAction={() => router.push("/chatrooms")} />
      <Card padding={0} style={{ paddingHorizontal: spacing.md + 2, paddingVertical: spacing.xs, gap: 0 }}>
        {rooms.map((r, i) => (
          <ListRow
            key={r.id}
            title={r.name}
            divider={i < rooms.length - 1}
            leading={
              <View style={{ width: 44, height: 44, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: scheme === "dark" ? "#2f2a55" : "#ece6fd" }}>
                <Emoji size={19} color={gold}>
                  {r.emoji ?? "💬"}
                </Emoji>
              </View>
            }
            trailing={
              r.unread > 0 ? (
                <View
                  accessibilityLabel={t.plural("mobile.profile.roomUnread", r.unread, { one: "{count} unread", other: "{count} unread" })}
                  style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: scheme === "dark" ? colors.accent : "#B1802C" }}
                >
                  <AppText style={{ fontSize: 11.5, lineHeight: 14, fontWeight: "700", color: colors.onAccent }}>{r.unread > 99 ? "99+" : t.number(r.unread)}</AppText>
                </View>
              ) : undefined
            }
            onPress={() => router.push({ pathname: "/chatrooms/[slug]", params: { slug: r.slug } })}
          />
        ))}
      </Card>
    </View>
  );
}

export default function ProfileScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const gutter = usePageGutter();
  const bottom = useBottomSpace();
  const compact = useCompact();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const profile = usePublicProfile(id);
  const self = profile.data?.isSelf ?? (!!me && me.id === id);

  const stats = useJourneyStats(self);
  const sidebar = useSidebar(self);
  const progress = useQuery({ queryKey: queryKeys.progress.all, queryFn: progressApi.overview, enabled: self });
  const myPosts = useMyPosts(self);
  const theirPosts = usePublicPosts(self ? "" : id);
  const posts = self ? myPosts : theirPosts;

  const block = useConfirmBlock();
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);

  const p = profile.data?.profile;
  const isBlocked = profile.data?.blockedByMe ?? false;
  // Private profile (server lib/privacy): not mutual followers → name, photo and a notice.
  const isPrivate = !self && (profile.data?.isPrivate ?? false);
  const canMessage = profile.data?.canMessage ?? true;

  const refresh = () => {
    void profile.refetch();
    void posts.refetch();
    if (self) {
      void stats.refetch();
      void sidebar.refetch();
      void progress.refetch();
    }
  };

  if (profile.isPending) return <LoadingView />;

  if (!p) {
    const notFound = isApiError(profile.error) && profile.error.status === 404;
    return (
      <View style={{ flex: 1, paddingHorizontal: gutter, gap: spacing.xl }}>
        <ProfileTopBar />
        {notFound ? (
          <EmptyState
            emoji="🔍"
            title={t("mobile.social.unavailableTitle", "This member isn't available")}
            message={t("mobile.social.unavailableMessage", "The account may have been closed or paused.")}
            actionLabel={t("mobile.social.goBack", "Go back")}
            onAction={() => (router.canGoBack() ? router.back() : router.replace("/profile"))}
          />
        ) : (
          <ErrorView error={profile.error} onRetry={() => profile.refetch()} />
        )}
      </View>
    );
  }

  const first = p.displayName.split(" ")[0] ?? p.displayName;
  const joined = t("mobile.profile.joined", "Joined {date}", { date: t.date(p.createdAt, { month: "long", year: "numeric" }) });
  const toggleBlock = () => void block.confirmBlock(p.id, p.displayName, !isBlocked);

  /* ── someone you've blocked (p45) ── */
  if (!self && isBlocked) {
    return (
      <View style={{ flex: 1, paddingHorizontal: gutter }}>
        <ProfileTopBar />
        <View style={{ paddingTop: spacing.xxl + spacing.lg, gap: spacing.md }}>
          <Avatar uri={p.avatarUrl} name={p.displayName} size={92} />
          <View style={{ gap: spacing.xs + 2, marginTop: spacing.xs }}>
            <AppText variant="page" align="center" style={{ fontSize: 23, lineHeight: 29 }} accessibilityRole="header">
              {t("mobile.social.youBlockedName", "You've blocked {name}", { name: first })}
            </AppText>
            <AppText tone="muted" align="center" style={{ fontSize: 14, lineHeight: 19 }}>
              {t("mobile.social.youBlockedMessage", "You won't see each other's posts, comments or messages. They aren't told that you blocked them.")}
            </AppText>
          </View>
          <Button title={t("mobile.social.unblock", "Unblock")} variant="secondary" onPress={toggleBlock} disabled={block.isPending} style={{ marginTop: spacing.md }} />
        </View>
      </View>
    );
  }

  /* ── header ── */
  let head;
  if (self) {
    const s = stats.data;
    const active = (progress.data?.streaks ?? []).filter((x) => !x.archived).sort((a, b) => b.days - a.days);
    const top = active[0];
    const topText = top ? streakText(top, t) : null;
    head = (
      <View>
        <ProfileCover uri={p.coverUrl} background={p.profileBackground} gutter={gutter} />
        <View style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
          <ProfileTopBar onMedia />
        </View>
        <View style={{ marginTop: -spacing.xl - 2, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.md }}>
          <Avatar uri={p.avatarUrl} name={p.displayName} size={76} />
          <Button title={t("mobile.profile.editProfile", "Edit profile")} variant="secondary" size="sm" onPress={() => router.push("/profile-edit")} style={{ marginBottom: spacing.xs }} />
        </View>
        <View style={{ gap: spacing.lg, marginTop: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="page" style={{ fontSize: 24, lineHeight: 30 }} accessibilityRole="header">
              {p.displayName}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
              {[joined, p.location].filter(Boolean).join(" · ")}
            </AppText>
            {p.bio ? <AppText style={{ marginTop: spacing.sm, fontSize: 15, lineHeight: 22 }}>{p.bio}</AppText> : null}
          </View>
          <ProfileStats
            stats={[
              { key: "posts", value: compact(s?.posts ?? p.postCount), label: t.plural("mobile.profile.statPostsLabel", s?.posts ?? p.postCount, { one: "Post", other: "Posts" }) },
              {
                key: "followers",
                value: compact(s?.followers ?? p.followerCount),
                label: t.plural("mobile.profile.statFollowersLabel", s?.followers ?? p.followerCount, { one: "Inspired", other: "Inspired" }),
                onPress: () => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "followers" } }),
              },
              {
                key: "following",
                value: compact(s?.following ?? p.followingCount),
                label: t.plural("mobile.profile.statFollowing", s?.following ?? p.followingCount, { one: "Inspirer", other: "Inspirers" }),
                onPress: () => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "following" } }),
              },
              { key: "replies", value: compact(s?.replies), label: t.plural("mobile.profile.statRepliesLabel", s?.replies ?? 0, { one: "Reply", other: "Replies" }) },
              { key: "rooms", value: compact(s?.rooms ?? p.roomCount), label: t.plural("mobile.profile.statRoomsLabel", s?.rooms ?? p.roomCount, { one: "Room", other: "Rooms" }), onPress: () => router.push("/chatrooms") },
              { key: "saved", value: compact(s?.saved), label: t("mobile.profile.statSaved", "Saved"), onPress: () => router.push("/saved") },
            ]}
          />
          {top && topText ? (
            <StreakCard
              title={`${t.number(top.days)} ${topText.unit}`}
              subtitle={
                top.days >= top.bestDays
                  ? t("mobile.profile.bestRunYet", "Your best run yet")
                  : t.plural("mobile.profile.bestRunWas", top.bestDays, { one: "Best run: {count} day", other: "Best run: {count} days" })
              }
              linkLabel={t("mobile.profile.allStreaks", "All streaks")}
              onLink={() => router.push("/progress")}
            />
          ) : (
            <StreakCard
              title={t("mobile.profile.noStreakTitle", "No streak yet")}
              subtitle={t("mobile.profile.noStreakHint", "Count the days that matter to you.")}
              linkLabel={t("mobile.profile.startStreak", "Start one")}
              onLink={() => router.push("/progress/streak")}
            />
          )}
          <TeacherOnProfile userId={p.id} self />
          <CavalryOnProfile userId={p.id} />
          <Badges badges={sidebar.data?.badges ?? []} />
          <Rooms rooms={sidebar.data?.rooms ?? []} />
          <GroupHeading label={t("mobile.profile.yourPosts", "Your posts")} />
        </View>
      </View>
    );
  } else {
    const streaks = profile.data?.streaks ?? [];
    const followsYou = profile.data?.followsYou ?? false;
    head = (
      <View>
        <ProfileCover uri={p.coverUrl} background={p.profileBackground} gutter={gutter} />
        <View style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
          <ProfileTopBar onMedia right={<IconButton icon="more-horiz" label={t("mobile.social.moreOptions", "More options")} tone="media" onPress={() => setMenu(true)} />} />
        </View>
        <View style={{ marginTop: -spacing.xl - 2 }}>
          <Avatar uri={p.avatarUrl} name={p.displayName} size={76} />
        </View>
        <View style={{ gap: spacing.lg, marginTop: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="page" style={{ fontSize: 24, lineHeight: 30 }} accessibilityRole="header">
              {p.displayName}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
              {isPrivate ? null : [joined, p.location].filter(Boolean).join(" · ")}
            </AppText>
            {followsYou ? (
              <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
                <StatusPill label={t("mobile.social.followsYou", "Inspired by you")} color={statusColors.gold} />
              </View>
            ) : null}
            {p.bio ? <AppText style={{ marginTop: spacing.sm, fontSize: 15, lineHeight: 22 }}>{p.bio}</AppText> : null}
          </View>
          {isPrivate ? <PrivateProfileNotice name={first} /> : <ProfileStats
            stats={[
              { key: "posts", value: compact(p.postCount), label: t.plural("mobile.profile.statPostsLabel", p.postCount, { one: "Post", other: "Posts" }) },
              {
                key: "followers",
                value: compact(p.followerCount),
                label: t.plural("mobile.profile.statFollowersLabel", p.followerCount, { one: "Inspired", other: "Inspired" }),
                onPress: () => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "followers" } }),
              },
              {
                key: "following",
                value: compact(p.followingCount),
                label: t.plural("mobile.profile.statFollowing", p.followingCount, { one: "Inspirer", other: "Inspirers" }),
                onPress: () => router.push({ pathname: "/u/[id]/connections", params: { id: p.id, tab: "following" } }),
              },
            ]}
          />}
          {/* Get inspired + Message side by side, same height; Donate (only
              when donations are on) sits underneath. */}
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <BigFollowButton userId={p.id} name={p.displayName} following={profile.data?.isFollowing ?? false} style={{ flex: 1 }} />
            {canMessage ? <Button
              title={t("mobile.social.message", "Message")}
              icon="chat-bubble-outline"
              variant="secondary"
              accessibilityLabel={t("mobile.social.messageA11y", "Message {name}", { name: p.displayName })}
              onPress={() => router.push({ pathname: "/messages/[userId]", params: { userId: p.id, name: p.displayName } })}
            /> : null}
          </View>
          {/* Hides itself while donations are off (admin switch / no Stripe key). */}
          <DonateButton kind="member" id={p.id} name={p.displayName} variant="tonal" style={{ alignSelf: "flex-start", marginTop: -spacing.xs }} />
          {streaks.map((st) => {
            const text = streakText(st, t);
            return <StreakCard key={st.id} title={`${t.number(st.days)} ${text.unit}`} subtitle={t("mobile.social.publicStreak", "Public streak")} />;
          })}
          {isPrivate ? null : <TeacherOnProfile userId={p.id} />}
          {isPrivate ? null : <CavalryOnProfile userId={p.id} />}
          <Badges badges={profile.data?.badges ?? []} />
          {isPrivate ? null : <GroupHeading label={t("mobile.social.theirPosts", "Posts")} />}
        </View>
      </View>
    );
  }

  return (
    <>
      <FlatList
        style={{ flex: 1, backgroundColor: "transparent" }}
        data={posts.posts}
        keyExtractor={(x) => x.id}
        renderItem={({ item }) => <PostCard post={item} />}
        ListHeaderComponent={<View style={{ paddingBottom: spacing.lg }}>{head}</View>}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottom + spacing.xl, flexGrow: 1 }}
        ListEmptyComponent={
          posts.isPending ? (
            <LoadingView />
          ) : posts.isError ? (
            <ErrorView error={posts.error} onRetry={() => posts.refetch()} />
          ) : isPrivate ? undefined : self ? (
            <EmptyState
              emoji="🌱"
              title={t("mobile.profile.noPosts", "No posts yet")}
              message={t("mobile.profile.noPostsMessage", "When you share something on the feed, it shows up here.")}
              actionLabel={t("mobile.profile.writeFirstPost", "Write your first post")}
              onAction={() => router.push("/post/new")}
            />
          ) : (
            <AppText tone="muted" align="center" style={{ paddingVertical: spacing.lg }}>
              {t("mobile.social.noPostsMessage", "{name} hasn't shared anything publicly.", { name: first })}
            </AppText>
          )
        }
        ListFooterComponent={
          posts.isFetchingNextPage ? (
            <LoadingMore />
          ) : !self ? (
            <Pressable onPress={() => setReporting(true)} accessibilityRole="button" style={{ alignSelf: "center", paddingVertical: spacing.lg, minHeight: 44 }}>
              <AppText tone="muted" style={{ fontSize: 13 }}>
                {t("mobile.report.member", "Report this member")}
              </AppText>
            </Pressable>
          ) : undefined
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
        }}
        refreshControl={<PullRefresh refreshing={profile.isRefetching} onRefresh={refresh} />}
      />
      {!self ? (
        <>
          <ActionSheet
            visible={menu}
            title={p.displayName}
            onClose={() => setMenu(false)}
            actions={[
              { label: t("mobile.report.member", "Report this member"), icon: "flag", onPress: () => setReporting(true) },
              { label: t("mobile.social.blockName", "Block {name}", { name: first }), hint: t("mobile.feed.blockHint", "You won't see each other's posts"), icon: "block", destructive: true, onPress: toggleBlock },
            ]}
          />
          <ReportSheet visible={reporting} title={t("mobile.report.member", "Report this member")} onClose={() => setReporting(false)} onSubmit={(b) => sendReport("MEMBER", p.id, b)} />
        </>
      ) : null}
    </>
  );
}
