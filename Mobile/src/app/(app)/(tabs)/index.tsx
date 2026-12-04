/**
 * Community feed (feed.md → Feed → List posts): wash header, today's
 * reflection, composer prompt, country filter, Gratitude wall tile, then the
 * infinite list of PostCards.
 * GET /api/user/posts/feed (cursor pages, newest first, optional countryId).
 *
 * Discovery strips (events, chat rooms, town heroes, open petitions) are
 * interleaved after posts 3, 6, 8 and 10 like the web feed (feed-client.tsx);
 * a feed too short to reach a slot gets that strip at the end, in order, and
 * the empty feed shows all four under the empty state. Strips hide themselves
 * while loading or when they have nothing.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { DISCOVERY_STRIPS, DiscoveryStrip, PostCard, useFeed, type DiscoveryStripKind } from "@/features/feed";
import { CountryFilter } from "@/features/feed/components/CountryFilter";
import { PostSkeleton } from "@/features/feed/components/PostSkeleton";
import { ReflectionCard } from "@/features/journal";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { alpha, useArea, usePageGround, useTheme, useTileLook } from "@/theme";
import { AppText, Emoji, Avatar, Button, EmptyState, ErrorView, Icon, PageHeader, usePageGutter, type IconName } from "@/ui";
import type { Feed } from "@/types/api-types";

function QuickButton({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  const { spacing, radius } = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.feed.quickOpenComposerA11y", "{label}: open the composer", { label })}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        minHeight: 44,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.pill,
        backgroundColor: alpha(color, "1A"),
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <Icon name={icon} size={18} color={color} />
      <AppText variant="label" style={{ color, fontWeight: "700" }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function ComposerPrompt() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("feed");
  const g = useArea("gratitude");
  const live = useArea("live");
  const t = useT();
  const user = useSession((s) => s.user);
  return (
    <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, padding: spacing.md, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar uri={user?.avatarUrl} name={user?.displayName} size={40} color={a.color} />
        <Pressable
          onPress={() => router.push("/post/new")}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.feed.composerPromptA11y", "What's on your mind? Write a post")}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: spacing.lg,
            borderRadius: radius.pill,
            backgroundColor: pressed ? colors.surfaceHover : colors.surfaceMuted,
            borderWidth: 1,
            borderColor: colors.border,
          })}
        >
          <AppText tone="subtle">{t("mobile.feed.postPlaceholder", "What's on your mind?")}</AppText>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <QuickButton icon="photo-library" label={t("mobile.feed.quickPhoto", "Photo")} color={a.text} onPress={() => router.push({ pathname: "/post/new", params: { attach: "photo" } })} />
        <QuickButton icon="videocam" label={t("mobile.feed.quickVideo", "Video")} color={live.text} onPress={() => router.push({ pathname: "/post/new", params: { attach: "video" } })} />
        <QuickButton icon="emoji-emotions" label={t("mobile.feed.quickFeeling", "Feeling")} color={g.text} onPress={() => router.push("/post/new")} />
      </View>
    </View>
  );
}

function GratitudeTile() {
  const { spacing, radius } = useTheme();
  const g = useArea("gratitude");
  const t = useT();
  const look = useTileLook(g.color, [g.strong, g.deep]);
  return (
    <Pressable
      onPress={() => router.push("/gratitude")}
      accessibilityRole="link"
      accessibilityLabel={t("mobile.feed.gratitudeTileA11y", "Gratitude wall. Read and share thank-yous")}
      style={({ pressed }) => ({ borderRadius: radius.xl, overflow: "hidden", transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <LinearGradient colors={look.fill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: look.disc }}>
          <Emoji size={22} color={look.icon}>
            💛
          </Emoji>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label" style={{ color: look.title, fontWeight: "700" }}>
            {t("mobile.feed.gratitudeTileTitle", "Gratitude wall")}
          </AppText>
          <AppText variant="caption" style={{ color: look.body }}>
            {t("mobile.feed.gratitudeTileHint", "Notice something good? Say thank you")}
          </AppText>
        </View>
        <Icon name="chevron-right" size={24} color={look.chevron} />
      </LinearGradient>
    </Pressable>
  );
}

const keyOf = (row: FeedRow) => row.key;

/** A row of the Home list: a post, or a discovery strip dropped between posts. */
type FeedRow = { kind: "post"; key: string; post: Feed.FeedPost } | { kind: "strip"; key: string; strip: DiscoveryStripKind };

/** Posts with the strips at their slots; slots past the end of a short feed fall to the bottom, in order. */
function interleave(posts: readonly Feed.FeedPost[]): FeedRow[] {
  const rows: FeedRow[] = [];
  posts.forEach((post, i) => {
    rows.push({ kind: "post", key: post.id, post });
    for (const s of DISCOVERY_STRIPS) if (s.afterIndex === i) rows.push({ kind: "strip", key: `strip-${s.kind}`, strip: s.kind });
  });
  for (const s of DISCOVERY_STRIPS) if (s.afterIndex >= posts.length) rows.push({ kind: "strip", key: `strip-${s.kind}`, strip: s.kind });
  return rows;
}

const PostRow = memo(function PostRow({ post, visible }: { post: Feed.FeedPost; visible: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ paddingBottom: spacing.md }}>
      <PostCard post={post} visible={visible} />
    </View>
  );
});

/** All four strips, stacked (empty feed). */
function EmptyFeedStrips({ countryId }: { countryId: string }) {
  const { spacing } = useTheme();
  return (
    <>
      {DISCOVERY_STRIPS.map((s) => (
        <DiscoveryStrip key={s.kind} kind={s.kind} countryId={countryId} style={{ paddingTop: spacing.lg }} />
      ))}
    </>
  );
}

export default function FeedScreen() {
  const { colors, spacing, radius } = useTheme();
  const ground = usePageGround();
  const a = useArea("feed");
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const [countryId, setCountryId] = useCountryFilter();
  const feed = useFeed(countryId || undefined);
  const listRef = useRef<FlatList<FeedRow>>(null);
  const rows = useMemo(() => (feed.posts.length ? interleave(feed.posts) : []), [feed.posts]);

  /* "New posts" pill: the top post changed while you were scrolled down. */
  const offset = useRef(0);
  const topId = useRef<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const first = feed.posts[0]?.id ?? null;
  useEffect(() => {
    if (topId.current && first && first !== topId.current && offset.current > 400) setFresh(true);
    topId.current = first;
  }, [first]);
  useEffect(() => {
    topId.current = null;
    setFresh(false);
  }, [countryId]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
    if (offset.current < 200) setFresh(false);
  }, []);

  const toTop = () => {
    setFresh(false);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  /* Which posts are on screen: a video in a card scrolled away is paused. */
  const [visibleKeys, setVisibleKeys] = useState<ReadonlySet<string>>(() => new Set());
  const viewability = useRef({ itemVisiblePercentThreshold: 30 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: readonly { key: string }[] }) => {
    setVisibleKeys(new Set(viewableItems.map((v) => v.key)));
  }).current;

  const stripStyle = useMemo(() => ({ paddingTop: spacing.xs, paddingBottom: spacing.lg }), [spacing]);
  const renderItem = useCallback(
    ({ item }: { item: FeedRow }) => (item.kind === "post" ? <PostRow post={item.post} visible={visibleKeys.has(item.key)} /> : <DiscoveryStrip kind={item.strip} countryId={countryId} style={stripStyle} />),
    [countryId, stripStyle, visibleKeys],
  );

  const empty = feed.isPending ? (
    <View style={{ gap: spacing.md }}>
      <PostSkeleton />
      <PostSkeleton photo />
      <PostSkeleton />
    </View>
  ) : feed.isError ? (
    <ErrorView error={feed.error} onRetry={() => void feed.refetch()} />
  ) : (
    <View>
      <EmptyState
        emoji="🌱"
        title={t("mobile.feed.emptyTitle", "Be the first to share")}
        message={
          countryId
            ? t("mobile.feed.emptyCountry", "No posts from this country yet. Start the conversation, or look everywhere.")
            : t("mobile.feed.emptyMessage", "The feed is quiet right now. How are you doing today?")
        }
        color={a.color}
        actionLabel={t("mobile.feed.writePost", "Write a post")}
        onAction={() => router.push("/post/new")}
      />
      {/* An empty feed is exactly who needs a way in: a new member, or a country filter with no posts yet. */}
      <EmptyFeedStrips countryId={countryId} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={keyOf}
        renderItem={renderItem}
        extraData={visibleKeys}
        viewabilityConfig={viewability}
        onViewableItemsChanged={onViewableItemsChanged}
        onScroll={onScroll}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ marginHorizontal: -gutter, gap: spacing.lg, paddingBottom: spacing.lg }}>
            <PageHeader
              area="feed"
              title={t("mobile.feed.title", "Community")}
              subtitle={t("mobile.feed.subtitle", "Share how you're doing. Kindness only, always.")}
              back={false}
              action={{ label: t("mobile.feed.postAction", "Post"), icon: "add", onPress: () => router.push("/post/new") }}>
              <CountryFilter value={countryId} onChange={setCountryId} />
            </PageHeader>
            <View style={{ paddingHorizontal: gutter, gap: spacing.md }}>
              <ReflectionCard />
              <ComposerPrompt />
              <GratitudeTile />
            </View>
          </View>
        }
        ListEmptyComponent={empty}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: insets.bottom + spacing.xxl, flexGrow: 1 }}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage && !feed.isFetchNextPageError) void feed.fetchNextPage();
        }}
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <View style={{ paddingVertical: spacing.xl }}>
              <ActivityIndicator color={a.color} />
            </View>
          ) : feed.isFetchNextPageError ? (
            <View style={{ paddingVertical: spacing.lg, alignItems: "center", gap: spacing.xs }}>
              <AppText variant="caption" tone="muted" align="center">
                {t("mobile.feed.loadMoreFailed", "Couldn't load more posts.")}
              </AppText>
              <Button title={t("mobile.feed.tryAgain", "Try again")} icon="refresh" variant="ghost" size="sm" color={a.text} onPress={() => void feed.fetchNextPage()} />
            </View>
          ) : feed.posts.length > 0 && !feed.hasNextPage ? (
            <AppText variant="caption" tone="muted" align="center" style={{ paddingVertical: spacing.xl }}>
              {t("mobile.feed.caughtUp", "You're all caught up")}
            </AppText>
          ) : undefined
        }
        refreshControl={<RefreshControl refreshing={feed.isRefetching && !feed.isFetchingNextPage} onRefresh={() => void feed.refetch()} tintColor={a.color} colors={[a.strong]} />}
      />
      {fresh ? (
        <Pressable
          onPress={toTop}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.feed.newPostsA11y", "New posts. Scroll to the top")}
          style={({ pressed }) => ({
            position: "absolute",
            top: insets.top + spacing.sm,
            alignSelf: "center",
            borderRadius: radius.pill,
            overflow: "hidden",
            transform: [{ scale: pressed ? 0.97 : 1 }],
          })}
        >
          <LinearGradient colors={[a.strong, a.deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg, minHeight: 44 }}>
            <Icon name="arrow-upward" size={18} color={colors.onHero} />
            <AppText variant="label" style={{ color: colors.onHero, fontWeight: "700" }}>
              {t("mobile.feed.newPosts", "New posts")}
            </AppText>
          </LinearGradient>
        </Pressable>
      ) : null}
    </View>
  );
}
