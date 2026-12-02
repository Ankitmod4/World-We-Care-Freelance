import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { PostCard } from "@/features/feed";
import { useSavedArticles, useSavedClips, useSavedPosts } from "@/features/saved";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { areas, useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, Icon, LoadingView, PageList, SegmentedControl, StatusPill } from "@/ui";
import type { Account } from "@/types/api-types";

type Tab = "posts" | "articles" | "clips";

/** Thumbnail: the photo, or gradient art with the emoji (Design.md §7 "missing photo"). */
function Thumb({ uri, emoji, colors: stops }: { uri: string | null; emoji: string; colors: readonly [string, string] }) {
  const { radius } = useTheme();
  const src = mediaUrl(uri);
  const box = { width: 84, height: 84, borderRadius: radius.md, overflow: "hidden" as const };
  if (src) return <Image source={src} style={box} contentFit="cover" cachePolicy="memory-disk" />;
  return (
    <LinearGradient colors={[stops[0], stops[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[box, { alignItems: "center", justifyContent: "center" }]}>
      <AppText style={{ fontSize: 30, lineHeight: 36 }}>{emoji}</AppText>
    </LinearGradient>
  );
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
          <AppText variant="cardTitle" numberOfLines={2}>
            {article.title}
          </AppText>
          {article.excerpt ? (
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {article.excerpt}
            </AppText>
          ) : null}
          <AppText variant="caption" tone="muted" numberOfLines={1}>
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
          <StatusPill label={`${clip.theme.emoji ?? "🎬"} ${clip.theme.name}`} color={areas.saved.color} />
          <AppText variant="cardTitle" numberOfLines={2}>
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
  }[tab];

  const segmented = (
    <SegmentedControl<Tab>
      options={[
        { value: "posts", label: t("mobile.saved.tabPosts", "Posts") },
        { value: "articles", label: t("mobile.saved.tabArticles", "Articles") },
        { value: "clips", label: t("mobile.saved.tabClips", "Clips") },
      ]}
      value={tab}
      onChange={setTab}
      color={a.strong}
      accessibilityLabel={t("mobile.saved.whatToShow", "What to show")}
    />
  );

  const current = tab === "posts" ? posts : tab === "articles" ? articles : clips;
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
      onAction={empty.action ? () => router.push(tab === "articles" ? "/articles" : tab === "clips" ? "/library" : "/") : undefined}
    />
  );

  const common = {
    area: "saved" as const,
    title: t("mobile.saved.title", "Saved 🔖"),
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
      ListFooterComponent={posts.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={posts.isRefetching && !posts.isFetchingNextPage}
      onRefresh={() => void posts.refetch()}
    />
  );
}
