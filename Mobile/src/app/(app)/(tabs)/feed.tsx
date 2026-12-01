import { memo, useCallback, useMemo, useRef, useState, type ComponentRef } from "react";
import { Animated, FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useCountries } from "@/features/auth";
import {
  ComposePrompt,
  Greeting,
  PostCard,
  PostMenuSheet,
  PostFocus,
  PostSkeleton,
  ReportSheet,
  type FocusOrigin,
  type PostCardHandlers,
  useFeed,
  usePostActions,
} from "@/features/feed";
import { useMe, useMySettings } from "@/features/profile";
import { useTabBarSpace } from "@/navigation/GlassTabBar";
import { useTheme } from "@/theme";
import { AmbientBackground, AppText, BlurTargetView, Chip, EmptyCard, ErrorView, GlassBar, Icon, Logo, toast, useGutter } from "@/ui";
import type { Feed } from "@/types/api-types";

const HEADER_H = 56;
/** Card layout from the Figma frame: 23 from each edge on phones, 25 between cards. Tablets centre the column (see useGutter). */
const FEED_SIDE = 23;
const FEED_GAP = 25;

/**
 * One row of the feed. Owns the ref used to measure where its card sits, so
 * the focus view can lift the card out from exactly that spot. While its
 * post is in focus the row keeps its space but goes invisible — the card
 * looks like it has left the list.
 */
const FeedItem = memo(function FeedItem({
  post,
  hidden,
  travel,
  onFocus,
  ...handlers
}: {
  post: Feed.FeedPost;
  hidden: boolean;
  /** The focus animation's clock (0 = in the feed, 1 = at the top). */
  travel: Animated.Value;
  onFocus: (post: Feed.FeedPost, origin: FocusOrigin, compose: boolean) => void;
} & Omit<PostCardHandlers, "onOpen" | "onComments">) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const open = (compose: boolean) => ref.current?.measureInWindow((_x, y) => onFocus(post, { y }, compose));
  return (
    <Animated.View
      ref={ref}
      // A fresh view each time `hidden` flips. Without it, a row whose opacity
      // was natively driven to 0 stays invisible after switching back to a
      // plain `opacity: 1` (the native animated node isn't always detached),
      // which left an empty slot in the feed after closing. The flip happens
      // under the focus overlay, so the remount is never seen.
      key={hidden ? "hidden" : "shown"}
      // While its post is in focus, the row cross-fades against the lifting
      // copy: gone after the first 15% of the card's travel to the top.
      style={hidden ? { opacity: travel.interpolate({ inputRange: [0, 0.15, 1], outputRange: [1, 0, 0] }) } : null}
    >
      <PostCard post={post} {...handlers} onOpen={() => open(false)} onComments={() => open(true)} />
    </Animated.View>
  );
});

/**
 * Feed — the first "Calm Glass" page.
 *
 * Layering (bottom → top): AmbientBackground wash, the scrolling list of
 * faux-glass PostCards, then the real-blur header. The list lives inside a
 * BlurTargetView so Android can blur what scrolls under the header; the
 * header is rendered AFTER it (a known expo-blur ordering requirement).
 */
export default function FeedScreen() {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const side = useGutter(FEED_SIDE);

  const me = useMe();
  const settings = useMySettings();
  const countries = useCountries();

  // Feed scope: everywhere, or the member's own country (web: header country picker).
  const [countryId, setCountryId] = useState<string | undefined>(undefined);
  const feed = useFeed(countryId);
  const actions = usePostActions();

  const focusTravel = useRef(new Animated.Value(0)).current;
  const [focus, setFocus] = useState<{ id: string; origin: FocusOrigin; compose: boolean; closing?: boolean } | null>(null);
  const [menuPost, setMenuPost] = useState<Feed.FeedPost | null>(null);
  const [reportPost, setReportPost] = useState<Feed.FeedPost | null>(null);

  // Read the live copy from the list so reactions/counts in focus stay current.
  const focusedPost = useMemo(() => (focus ? (feed.posts.find((p) => p.id === focus.id) ?? null) : null), [feed.posts, focus]);
  const scoped = countries.data?.find((c) => c.id === countryId);

  const toggleScope = () => {
    if (countryId) return setCountryId(undefined);
    if (!settings.data?.countryId) return toast("Choose your country in Settings to see posts from near you.");
    setCountryId(settings.data.countryId);
  };

  // Stable handlers so memoised cards don't re-render on every parent render.
  const onReact = useCallback((post: Feed.FeedPost, type: Feed.FeedReactionType) => actions.react.mutate({ post, type }), [actions.react]);
  const onSave = useCallback((post: Feed.FeedPost) => actions.save.mutate(post), [actions.save]);
  const onMenu = useCallback((post: Feed.FeedPost) => setMenuPost(post), []);
  const onFocus = useCallback(
    (post: Feed.FeedPost, origin: FocusOrigin, compose: boolean) => setFocus({ id: post.id, origin, compose }),
    [],
  );

  const top = insets.top + HEADER_H;

  // The header blends into the background at rest and frosts in as posts
  // scroll under it: its glass fades from 0 → 1 over the first 32dp of scroll.
  const scrollY = useRef(new Animated.Value(0)).current;
  const headerGlass = scrollY.interpolate({ inputRange: [0, 32], outputRange: [0, 1], extrapolate: "clamp" });

  return (
    <View style={{ flex: 1 }}>
      <BlurTargetView ref={blurTarget} style={{ flex: 1 }}>
        <AmbientBackground wash="brand" />
        <Animated.FlatList
          data={feed.isPending ? [] : feed.posts}
          keyExtractor={(p) => p.id}
          extraData={focus}
          renderItem={({ item }) => (
            <FeedItem
              post={item}
              hidden={focus?.id === item.id && !focus.closing}
              travel={focusTravel}
              onFocus={onFocus}
              onReact={onReact}
              onSave={onSave}
              onMenu={onMenu}
            />
          )}
          contentContainerStyle={{
            paddingTop: top + spacing.lg,
            paddingBottom: tabSpace + spacing.xl,
            // Figma "Calm feed · Dark": cards sit 23 from the screen edges and 25 apart;
            // on tablets the column is centred and capped at CONTENT_MAX_WIDTH.
            paddingHorizontal: side,
            gap: FEED_GAP,
            flexGrow: 1,
          }}
          ListHeaderComponent={
            <View style={{ gap: spacing.lg, marginBottom: spacing.xs }}>
              {me ? <Greeting name={me.displayName} /> : null}
              {me ? <ComposePrompt name={me.displayName} avatarUrl={me.avatarUrl} onPress={() => router.push("/compose")} /> : null}
              {scoped ? (
                <AppText variant="eyebrow" tone="muted" style={{ marginLeft: 4 }}>
                  {`Showing posts from ${scoped.name}`}
                </AppText>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            feed.isPending ? (
              <View style={{ gap: FEED_GAP }}>
                <PostSkeleton />
                <PostSkeleton />
                <PostSkeleton />
              </View>
            ) : feed.isError ? (
              <ErrorView error={feed.error} onRetry={() => feed.refetch()} />
            ) : (
              <EmptyCard
                icon="chat"
                title="It's quiet here"
                message={scoped ? `No posts from ${scoped.name} yet. Yours could be the first.` : "Be the first to share something today."}
              />
            )
          }
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
          }}
          ListFooterComponent={feed.isFetchingNextPage ? <PostSkeleton /> : undefined}
          refreshControl={
            <RefreshControl
              refreshing={feed.isRefetching && !feed.isFetchingNextPage}
              onRefresh={() => void feed.refetch()}
              tintColor={colors.brand}
              colors={[colors.brand]}
              progressBackgroundColor={colors.surface}
              progressViewOffset={top}
            />
          }
          showsVerticalScrollIndicator={false}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
          scrollEventThrottle={16}
        />
      </BlurTargetView>

      {/* Rendered after the BlurTargetView on purpose: see the note above. */}
      {/* Header glass: invisible at the top of the feed (the background shows
          through, as in the Figma frame), frosting in as content scrolls under. */}
      <Animated.View
        pointerEvents="none"
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: top, opacity: headerGlass }}
      >
        <GlassBar blurTarget={blurTarget} edge="bottom" style={{ flex: 1 }} />
      </Animated.View>
      {/* Header content: always visible, sits on top of the glass. */}
      <View
        pointerEvents="box-none"
        style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: insets.top }}
      >
        <View
          style={{
            height: HEADER_H,
            flexDirection: "row",
            alignItems: "center",
            // Same edge as the cards, so the logo lines up with them.
            paddingHorizontal: side,
            gap: spacing.sm,
          }}
        >
          <Logo size={30} />
          <AppText variant="subheading" style={{ flex: 1 }} numberOfLines={1}>
            World We Care
          </AppText>
          <Chip
            label={scoped ? `${scoped.emojiFlag ?? ""} ${scoped.name}`.trim() : "Everywhere"}
            selected={!!scoped}
            onPress={toggleScope}
            leading={scoped ? undefined : <Icon name="globe" size={16} color={colors.textMuted} />}
          />
        </View>
      </View>

      {/* Focus view sits above the header too; it blurs the feed via the same target. */}
      <PostFocus
        post={focusedPost}
        origin={focus?.origin ?? null}
        composeOnOpen={focus?.compose ?? false}
        blurTarget={blurTarget}
        handlers={{ onReact, onSave, onMenu }}
        onClosing={() => setFocus((f) => (f ? { ...f, closing: true } : f))}
        onClosed={() => setFocus(null)}
        travel={focusTravel}
      />
      <PostMenuSheet
        post={menuPost}
        onClose={() => setMenuPost(null)}
        onDelete={(p) => actions.remove.mutate(p)}
        onReport={(p) => setReportPost(p)}
        onBlock={(p) => actions.block.mutate(p)}
      />
      <ReportSheet
        visible={!!reportPost}
        title="Report post"
        onClose={() => setReportPost(null)}
        onSubmit={(body) => {
          if (reportPost) actions.report.mutate({ postId: reportPost.id, body });
          setReportPost(null);
        }}
      />
    </View>
  );
}
