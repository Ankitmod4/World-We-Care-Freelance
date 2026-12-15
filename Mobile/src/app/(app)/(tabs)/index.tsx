/**
 * Home (feed.md → Feed → List posts), as designed: date + "Good morning,
 * {name}" header with search and the bell, the check-in card, the Gratitude
 * wall and "Having a hard day?" photo tiles, then the infinite list of posts.
 * GET /api/user/posts/feed (cursor pages, newest first, optional countryId).
 * The country filter sits in a small label row above the posts.
 *
 * Discovery strips (events, chat rooms, town heroes, open petitions) are
 * interleaved after posts 3, 6, 8 and 10 like the web feed (feed-client.tsx);
 * a feed too short to reach a slot gets that strip at the end, in order, and
 * the empty feed shows all four under the empty state. Strips hide themselves
 * while loading or when they have nothing.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DISCOVERY_STRIPS, DiscoveryStrip, PostCard, useFeed, type DiscoveryStripKind } from "@/features/feed";
import { CountryFilter } from "@/features/feed/components/CountryFilter";
import { CheckInCard, HomeHeader, HomeTiles } from "@/features/feed/components/HomeTop";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, LoadingMore, PullRefresh, SkeletonPost, useBottomSpace, usePageGutter } from "@/ui";
import type { Feed } from "@/types/api-types";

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

/** "COMMUNITY · Everywhere ▾": the feed's country filter, as a gold label row. */
function FeedFilterRow({ countryId, onChange }: { countryId: string; onChange: (id: string) => void }) {
  const { spacing, gold, typography } = useTheme();
  const t = useT();
  return (
    <CountryFilter
      value={countryId}
      onChange={onChange}
      renderTrigger={(open, selected) => (
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.xs }}>
          <AppText accessibilityRole="header" style={[typography.group, { flex: 1, color: gold, textTransform: "uppercase" }]}>
            {selected ? t("mobile.feed.postsFrom", "Posts from {country}", { country: selected.name }) : t("mobile.feed.community", "Community")}
          </AppText>
          <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={selected ? t("mobile.feed.changeCountryA11y", "Showing posts from {country}. Change country", { country: selected.name }) : t("mobile.feed.chooseCountryA11y", "Showing posts from everywhere. Choose a country")}
            hitSlop={spacing.md}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: spacing.xs, opacity: pressed ? 0.7 : 1 })}
          >
            <AppText style={{ color: gold, fontSize: 13, lineHeight: 17, fontWeight: "600" }}>{selected ? t("mobile.feed.change", "Change") : t("mobile.feed.everywhere", "Everywhere")}</AppText>
            <Icon name="expand-more" size={16} color={gold} />
          </Pressable>
        </View>
      )}
    />
  );
}

export default function FeedScreen() {
  const { colors, spacing, radius, gradients, gold } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const bottom = useBottomSpace();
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
      <SkeletonPost />
      <SkeletonPost photo />
      <SkeletonPost />
    </View>
  ) : feed.isError ? (
    <ErrorView error={feed.error} onRetry={() => void feed.refetch()} />
  ) : (
    <View>
      {countryId ? (
        <EmptyState
          emoji="💜"
          title={t("mobile.feed.emptyCountryTitle", "Nothing from here yet")}
          message={t("mobile.feed.emptyCountry", "No posts from this country yet. Start the conversation, or look everywhere.")}
          actionLabel={t("mobile.feed.lookEverywhere", "Look everywhere")}
          onAction={() => setCountryId("")}
          secondaryLabel={t("mobile.feed.writePost", "Write a post")}
          onSecondary={() => router.push("/post/new")}
        />
      ) : (
        <EmptyState
          emoji="💜"
          title={t("mobile.feed.quietTitle", "It's quiet here for now")}
          message={t("mobile.feed.quietMessage", "Find a few people who inspire you, or share how you're doing.")}
          actionLabel={t("mobile.feed.findPeople", "Find people who inspire you")}
          onAction={() => router.push("/members")}
        />
      )}
      {/* An empty feed is exactly who needs a way in: a new member, or a country filter with no posts yet. */}
      <EmptyFeedStrips countryId={countryId} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "transparent" }}>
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
          <View style={{ marginHorizontal: -gutter, gap: spacing.md + 2, paddingBottom: spacing.md }}>
            <HomeHeader />
            <View style={{ paddingHorizontal: gutter, gap: spacing.md }}>
              <CheckInCard posts={feed.posts} />
              <HomeTiles />
              <FeedFilterRow countryId={countryId} onChange={setCountryId} />
            </View>
          </View>
        }
        ListEmptyComponent={empty}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottom + spacing.xl, flexGrow: 1 }}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage && !feed.isFetchNextPageError) void feed.fetchNextPage();
        }}
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <LoadingMore />
          ) : feed.isFetchNextPageError ? (
            <View style={{ paddingVertical: spacing.lg, alignItems: "center", gap: spacing.xs }}>
              <AppText variant="caption" tone="muted" align="center">
                {t("mobile.feed.loadMoreFailed", "Couldn't load more posts.")}
              </AppText>
              <Button title={t("mobile.feed.tryAgain", "Try again")} icon="refresh" variant="ghost" size="sm" onPress={() => void feed.fetchNextPage()} />
            </View>
          ) : feed.posts.length > 0 && !feed.hasNextPage ? (
            <AppText variant="caption" tone="muted" align="center" style={{ paddingVertical: spacing.xl }}>
              {t("mobile.feed.caughtUp", "You're all caught up")}
            </AppText>
          ) : undefined
        }
        refreshControl={<PullRefresh refreshing={feed.isRefetching && !feed.isFetchingNextPage} onRefresh={() => void feed.refetch()} tintColor={gold} colors={[colors.brand]} />}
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
          <LinearGradient colors={[gradients.aurora[0], gradients.aurora[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg, minHeight: 44 }}>
            <Icon name="arrow-upward" size={18} color="#ffffff" />
            <AppText variant="label" style={{ color: "#ffffff", fontWeight: "700" }}>
              {t("mobile.feed.newPosts", "New posts")}
            </AppText>
          </LinearGradient>
        </Pressable>
      ) : null}
    </View>
  );
}
