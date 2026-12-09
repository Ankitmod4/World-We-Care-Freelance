/**
 * Saved (p43–44): one list of everything you bookmarked — posts, articles,
 * clips, places — with chips to narrow it down. Each row opens the thing.
 */
import { memo, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { GlyphTile, type GlyphShape } from "@/features/profile";
import { usePlaces, usePlaceTypeInfo, type PlacesFilters } from "@/features/places";
import { useSavedArticles, useSavedClips, useSavedPosts } from "@/features/saved";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, ListRow, LoadingMore, LoadingView, PageList, usePageGutter } from "@/ui";

type Tab = "all" | "posts" | "articles" | "clips" | "places";

/** Every saved place, in any country: the Places page's own "Saved" list. */
const SAVED_PLACES: PlacesFilters = { types: [], donorOnly: false, countryId: "", stateId: "", q: "", saved: true };

interface Row {
  key: string;
  kind: Exclude<Tab, "all">;
  title: string;
  subtitle: string;
  shape: GlyphShape;
  /** For "All": newest first (posts keep the server's order at the end). */
  at: number;
  open: () => void;
}

const SavedRow = memo(function SavedRow({ row, last }: { row: Row; last: boolean }) {
  return <ListRow title={row.title} subtitle={row.subtitle} leading={<GlyphTile shape={row.shape} />} divider={!last} onPress={row.open} />;
});

function clock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export default function SavedScreen() {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
  const [tab, setTab] = useState<Tab>("all");
  const all = tab === "all";
  const posts = useSavedPosts();
  const articles = useSavedArticles(all || tab === "articles");
  const clips = useSavedClips(all || tab === "clips");
  const places = usePlaces(SAVED_PLACES, all || tab === "places");
  const placeInfo = usePlaceTypeInfo("");

  const kindLabel = {
    posts: t("mobile.saved.kindPost", "Post"),
    articles: t("mobile.saved.kindArticle", "Article"),
    clips: t("mobile.saved.kindClip", "Clip"),
    places: t("mobile.saved.kindPlace", "Place"),
  };

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (all || tab === "articles") {
      for (const a of articles.data ?? []) {
        out.push({
          key: `a-${a.id}`,
          kind: "articles",
          title: a.title,
          subtitle: [kindLabel.articles, a.category?.name ?? t("mobile.saved.magazine", "Magazine"), a.readMinutes ? t("mobile.saved.readMinutes", "{minutes} min read", { minutes: t.number(a.readMinutes) }) : null].filter(Boolean).join(" · "),
          shape: "notebook",
          at: Date.parse(a.savedAt),
          open: () => router.push(`/articles/${a.slug}`),
        });
      }
    }
    if (all || tab === "places") {
      for (const p of places.places) {
        const meta = placeInfo.metaFor(p.type);
        out.push({
          key: `p-${p.id}`,
          kind: "places",
          title: p.name,
          subtitle: [kindLabel.places, meta.label, p.city, p.distanceKm !== null ? t("mobile.saved.km", "{km} km", { km: t.number(p.distanceKm, { maximumFractionDigits: 1 }) }) : null].filter(Boolean).join(" · "),
          shape: "map-pin",
          at: 0,
          open: () => router.push(`/places/${p.slug}`),
        });
      }
    }
    if (all || tab === "clips") {
      for (const c of clips.data ?? []) {
        out.push({
          key: `c-${c.id}`,
          kind: "clips",
          title: c.title,
          subtitle: [kindLabel.clips, c.theme.name, c.durationSec ? clock(c.durationSec) : null].filter(Boolean).join(" · "),
          shape: "play:fill",
          at: Date.parse(c.savedAt),
          open: () => router.push({ pathname: "/library/clip/[id]", params: { id: c.id, theme: c.theme.slug } }),
        });
      }
    }
    if (all || tab === "posts") {
      for (const p of posts.posts) {
        const first = p.body.split("\n").find((l) => l.trim())?.replace(/[*_~]/g, "").trim() ?? "";
        out.push({
          key: `s-${p.id}`,
          kind: "posts",
          title: first.length > 90 ? `${first.slice(0, 88).trimEnd()}…` : first || t("mobile.saved.photoPost", "A photo post"),
          subtitle: [kindLabel.posts, p.isAnonymous ? t("mobile.saved.anonymous", "Anonymous") : p.authorName].join(" · "),
          shape: "chat-circle",
          at: -1,
          open: () => router.push({ pathname: "/post/[id]", params: { id: p.id } }),
        });
      }
    }
    return all ? out.sort((x, y) => y.at - x.at) : out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, tab, articles.data, places.places, clips.data, posts.posts, placeInfo, t]);

  const current = { all: posts, posts, articles, clips, places }[tab];
  const pending = all ? posts.isPending || articles.isPending || clips.isPending || places.isPending : current.isPending;
  const error = all ? [posts, articles, clips, places].find((q) => q.isError) : current.isError ? current : undefined;

  const empty = {
    all: { emoji: "🔖", title: t("mobile.saved.nothingSaved", "Nothing saved yet"), message: t("mobile.saved.nothingSavedMessage", "Tap the bookmark on any post, article, clip or place to keep it here for later."), action: undefined, href: undefined },
    posts: { emoji: "🔖", title: t("mobile.saved.noPosts", "No saved posts"), message: t("mobile.saved.noPostsMessage", "Tap the bookmark on a post to keep it here."), action: t("mobile.saved.browseFeed", "Browse the feed"), href: "/" as const },
    articles: { emoji: "📖", title: t("mobile.saved.noArticles", "No saved articles"), message: t("mobile.saved.noArticlesMessage", "Articles you bookmark will show up here."), action: t("mobile.saved.openMagazine", "Open the magazine"), href: "/articles" as const },
    clips: { emoji: "🎬", title: t("mobile.saved.noClips", "No saved clips"), message: t("mobile.saved.noClipsMessage", "Clips you save from the library will show up here."), action: t("mobile.saved.openLibrary", "Open the library"), href: "/library" as const },
    places: { emoji: "📍", title: t("mobile.saved.noPlaces", "No saved places"), message: t("mobile.saved.noPlacesMessage", "Places you save from the directory will show up here."), action: t("mobile.saved.openPlaces", "Find places"), href: "/places" as const },
  }[tab];

  const anything = (posts.posts.length || articles.data?.length || clips.data?.length || places.places.length) ?? 0;
  const tabs: { value: Tab; label: string }[] = [
    { value: "all", label: t("mobile.saved.tabAll", "All") },
    { value: "posts", label: t("mobile.saved.tabPosts", "Posts") },
    { value: "articles", label: t("mobile.saved.tabArticles", "Articles") },
    { value: "clips", label: t("mobile.saved.tabClips", "Clips") },
    { value: "places", label: t("mobile.saved.tabPlaces", "Places") },
  ];

  const chips =
    all && !pending && !anything ? null : (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -gutter }}
        contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm + 2 }}
        accessibilityRole="tablist"
        accessibilityLabel={t("mobile.saved.whatToShow", "What to show")}
      >
        {tabs.map((o) => (
          <Chip key={o.value} label={o.label} active={tab === o.value} onPress={() => setTab(o.value)} />
        ))}
      </ScrollView>
    );

  const loadMore = () => {
    if ((all || tab === "posts") && posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
    if ((all || tab === "places") && places.hasNextPage && !places.isFetchingNextPage) void places.fetchNextPage();
  };

  return (
    <PageList
      area="saved"
      title={t("mobile.saved.title", "Saved")}
      back
      controls={chips}
      data={pending || error ? [] : rows}
      keyExtractor={(r) => r.key}
      renderItem={({ item, index }) => <SavedRow row={item} last={index === rows.length - 1} />}
      ListEmptyComponent={
        pending ? (
          <LoadingView />
        ) : error ? (
          <ErrorView error={error.error} onRetry={() => void error.refetch()} />
        ) : (
          <View style={{ paddingTop: spacing.xl }}>
            <EmptyState emoji={empty.emoji} title={empty.title} message={empty.message} actionLabel={empty.action} onAction={empty.href ? () => router.push(empty.href) : undefined} />
          </View>
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={loadMore}
      ListFooterComponent={posts.isFetchingNextPage || places.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={posts.isRefetching || articles.isRefetching || clips.isRefetching || places.isRefetching}
      onRefresh={() => {
        void posts.refetch();
        if (all || tab === "articles") void articles.refetch();
        if (all || tab === "clips") void clips.refetch();
        if (all || tab === "places") void places.refetch();
      }}
    />
  );
}
