import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Cover } from "@/features/content";
import { PostCard } from "@/features/feed";
import { PlaceCard, usePlaces, usePlaceTypeInfo, type PlacesFilters } from "@/features/places";
import { useSavedArticles, useSavedClips, useSavedPosts } from "@/features/saved";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { areas, useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, Icon, LoadingMore, LoadingView, PageList, SegmentedControl, StatusPill } from "@/ui";
import type { Account } from "@/types/api-types";

type Tab = "posts" | "articles" | "clips" | "places";

/** Every saved place, in any country: the Places page's own "Saved" list. */
const SAVED_PLACES: PlacesFilters = { types: [], donorOnly: false, countryId: "", stateId: "", q: "", saved: true };

/** Thumbnail (small `-thumb` image, falling back to the full one), or gradient art with the emoji (Design.md §7 "missing photo"). */
function Thumb({ uri, emoji, colors: stops }: { uri: string | null; emoji: string; colors: readonly [string, string] }) {
  const { radius } = useTheme();
  return <Cover uri={uri} emoji={emoji} palette={{ color: stops[0], deep: stops[1] }} size={84} rounded={radius.md} thumb />;
}

function ArticleRow({ article }: { article: Account.AccountSavedArticle }) {
  const { spacing } = useTheme();
  const a = useArea("saved");
  const t = useT();
  return (
    <Card onPress={() => router.push(`/articles/${article.slug}`)} accessibilityLabel={t("mobile.saved.articleA11y", "{title}. Opens the article", { title: article.title })} color={a.color}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Thumb uri={article.coverUrl} emoji="📄" colors={[areas.journal.color, areas.journal.deep]} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          {article.category ? <StatusPill label={article.category.name} color={areas.journal.color} /> : null}
          <AppText variant="cardTitle">
            {article.title}
          </AppText>
          {article.excerpt ? (
            <AppText variant="caption" tone="muted">
              {article.excerpt}
            </AppText>
          ) : null}
          <AppText variant="caption" tone="muted">
            {[
              article.readMinutes ? t("mobile.saved.readMinutes", "{minutes} min read", { minutes: t.number(article.readMinutes) }) : null,
              t("mobile.saved.savedAgo", "Saved {time}", { time: timeAgo(article.savedAt) }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

function ClipRow({ clip }: { clip: Account.AccountSavedClip }) {
  const { spacing } = useTheme();
  const a = useArea("saved");
  const t = useT();
  return (
    <Card onPress={() => router.push({ pathname: "/library/clip/[id]", params: { id: clip.id, theme: clip.theme.slug } })} accessibilityLabel={t("mobile.saved.clipA11y", "{title}. Opens the clip", { title: clip.title })} color={a.color}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Thumb uri={clip.posterUrl} emoji={clip.theme.emoji ?? "🎬"} colors={[areas.saved.color, areas.saved.deep]} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <StatusPill emoji={clip.theme.emoji ?? "🎬"} label={clip.theme.name} color={areas.saved.color} />
          <AppText variant="cardTitle">
            {clip.title}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="play-circle-outline" size={16} />
            <AppText variant="caption" tone="muted">
              {clip.durationSec ? `${Math.floor(clip.durationSec / 60)}:${String(clip.durationSec % 60).padStart(2, "0")} · ` : ""}
              {t("mobile.saved.savedAgo", "Saved {time}", { time: timeAgo(clip.savedAt) })}
            </AppText>
          </View>
        </View>
      </View>
    </Card>
  );
}

export default function SavedScreen() {
  const { spacing } = useTheme();
  const a = useArea("saved");
  const t = useT();
  const [tab, setTab] = useState<Tab>("posts");
  const posts = useSavedPosts();
  const articles = useSavedArticles(tab === "articles");
  const clips = useSavedClips(tab === "clips");
  const places = usePlaces(SAVED_PLACES, tab === "places");
  const placeInfo = usePlaceTypeInfo("");

  const empty = {
    posts: {
      emoji: "🔖",
      title: t("mobile.saved.noPosts", "No saved posts"),
      message: t("mobile.saved.noPostsMessage", "Tap the bookmark on a post to keep it here."),
      action: t("mobile.saved.browseFeed", "Browse the feed"),
    },
    articles: {
      emoji: "📄",
      title: t("mobile.saved.noArticles", "No saved articles"),
      message: t("mobile.saved.noArticlesMessage", "Articles you bookmark will show up here."),
      action: t("mobile.saved.openMagazine", "Open the magazine"),
    },
    clips: {
      emoji: "🎬",
      title: t("mobile.saved.noClips", "No saved clips"),
      message: t("mobile.saved.noClipsMessage", "Clips you save from the library will show up here."),
      action: t("mobile.saved.openLibrary", "Open the library"),
    },
    places: {
      emoji: "📍",
      title: t("mobile.saved.noPlaces", "No saved places"),
      message: t("mobile.saved.noPlacesMessage", "Places you save from the directory will show up here."),
      action: t("mobile.saved.openPlaces", "Find places"),
    },
  }[tab];

  const segmented = (
    <SegmentedControl<Tab>
      options={[
        { value: "posts", label: t("mobile.saved.tabPosts", "Posts") },
        { value: "articles", label: t("mobile.saved.tabArticles", "Articles") },
        { value: "clips", label: t("mobile.saved.tabClips", "Clips") },
        { value: "places", label: t("mobile.saved.tabPlaces", "Places") },
      ]}
      value={tab}
      onChange={setTab}
      color={a.strong}
      accessibilityLabel={t("mobile.saved.whatToShow", "What to show")}
    />
  );

  const current = { posts, articles, clips, places }[tab];
  const emptyView = current.isPending ? (
    <LoadingView />
  ) : current.isError ? (
    <ErrorView error={current.error} onRetry={() => current.refetch()} />
  ) : (
    <EmptyState
      emoji={empty.emoji}
      title={empty.title}
      message={empty.message}
      color={a.color}
      actionLabel={empty.action}
      onAction={empty.action ? () => router.push(({ posts: "/", articles: "/articles", clips: "/library", places: "/places" } as const)[tab]) : undefined}
    />
  );

  const common = {
    area: "saved" as const,
    title: t("mobile.saved.title", "Saved"),
    subtitle: t("mobile.saved.subtitle", "Things you wanted to come back to."),
    controls: segmented,
    ItemSeparatorComponent: () => <View style={{ height: spacing.md }} />,
    ListEmptyComponent: emptyView,
  };

  if (tab === "articles") {
    return (
      <PageList
        {...common}
        data={articles.data ?? []}
        keyExtractor={(x) => x.id}
        renderItem={({ item }) => <ArticleRow article={item} />}
        refreshing={articles.isRefetching}
        onRefresh={() => void articles.refetch()}
      />
    );
  }
  if (tab === "places") {
    return (
      <PageList
        {...common}
        data={places.places}
        keyExtractor={(x) => x.id}
        renderItem={({ item }) => <PlaceCard place={item} meta={placeInfo.metaFor(item.type)} onPress={() => router.push(`/places/${item.slug}`)} />}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (places.hasNextPage && !places.isFetchingNextPage) void places.fetchNextPage();
        }}
        ListFooterComponent={places.isFetchingNextPage ? <LoadingMore /> : undefined}
        refreshing={places.isRefetching && !places.isFetchingNextPage}
        onRefresh={() => void places.refetch()}
      />
    );
  }
  if (tab === "clips") {
    return (
      <PageList
        {...common}
        data={clips.data ?? []}
        keyExtractor={(x) => x.id}
        renderItem={({ item }) => <ClipRow clip={item} />}
        refreshing={clips.isRefetching}
        onRefresh={() => void clips.refetch()}
      />
    );
  }
  return (
    <PageList
      {...common}
      data={posts.posts}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => <PostCard post={item} />}
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
      }}
      ListFooterComponent={posts.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={posts.isRefetching && !posts.isFetchingNextPage}
      onRefresh={() => void posts.refetch()}
    />
  );
}
