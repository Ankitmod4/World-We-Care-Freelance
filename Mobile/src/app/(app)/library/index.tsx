/**
 * Video library (design): THEMES YOU FOLLOW as tiles with clip counts, then
 * the newest clips from those themes as rows (infinite). "All themes" shows
 * every theme so new ones can be found and followed; with none followed yet,
 * every theme shows.
 */
import { useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useFollowingClips, useLibraryThemes } from "@/features/content";
import { ClipListRow } from "@/features/content/components/ClipTile";
import { LibraryThemeTile } from "@/features/content/components/LibraryThemeCard";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, LoadingMore, LoadingView, PageList, SectionHeader, usePageGutter } from "@/ui";
import type { Content as C } from "@/types/api-types";

const openTheme = (slug: string) => router.push({ pathname: "/library/[slug]", params: { slug } });

/** Tiles three to a row on phones (two on narrow screens / large text), more on tablets. */
function ThemeGrid({ themes, markFollowed }: { themes: C.LibraryTheme[]; markFollowed: boolean }) {
  const { spacing } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const gutter = usePageGutter();
  const gap = spacing.md - 2;
  const inner = Math.min(width, 720 + gutter * 2) - gutter * 2;
  const min = 96 * Math.max(1, fontScale);
  const cols = Math.max(2, Math.min(6, Math.floor((inner + gap) / (min + gap))));
  const tile = Math.floor((inner - gap * (cols - 1)) / cols);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
      {themes.map((th) => (
        <LibraryThemeTile key={th.id} theme={th} width={tile} markFollowed={markFollowed} onPress={() => openTheme(th.slug)} />
      ))}
    </View>
  );
}

export default function LibraryScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const [showAll, setShowAll] = useState(false);
  const themes = useLibraryThemes();
  const all = themes.data ?? [];
  const followed = all.filter((th) => th.following);
  const followsAny = followed.length > 0;
  const following = useFollowingClips(followsAny);
  const shown = followsAny && !showAll ? followed : all;

  const intro = themes.isPending ? (
    <LoadingView />
  ) : themes.isError ? (
    <ErrorView error={themes.error} onRetry={() => void themes.refetch()} />
  ) : all.length ? (
    <View style={{ gap: spacing.md - 2 }}>
      <SectionHeader
        title={!followsAny ? t("mobile.library.themes", "Themes") : showAll ? t("mobile.library.allThemes", "All themes") : t("mobile.library.themesYouFollow", "Themes you follow")}
        actionLabel={followsAny && followed.length < all.length ? (showAll ? t("mobile.library.onlyFollowed", "Only followed") : t("mobile.library.seeAllThemes", "All themes")) : undefined}
        onAction={() => setShowAll((v) => !v)}
      />
      <ThemeGrid themes={shown} markFollowed={showAll} />
      {!followsAny ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.library.followHint", "Follow a theme and its newest clips show up here.")}
        </AppText>
      ) : null}
    </View>
  ) : (
    <EmptyState
      emoji="🎬"
      title={t("mobile.library.emptyTitle", "The library is being filled")}
      message={t("mobile.library.emptyMessage", "Our team is curating short, positive clips. Check back soon.")}
    />
  );

  return (
    <PageList
      area="library"
      title={t("mobile.library.title", "Video library")}
      intro={intro}
      data={followsAny ? following.clips : []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => <ClipListRow clip={item} onPress={() => router.push({ pathname: "/library/clip/[id]", params: { id: item.id, theme: item.theme.slug } })} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.lg + 2 }} />}
      ListEmptyComponent={
        followsAny ? (
          following.isPending ? (
            <LoadingView />
          ) : following.isError ? (
            <ErrorView error={following.error} onRetry={() => void following.refetch()} />
          ) : (
            <AppText variant="caption" tone="muted">
              {t("mobile.library.followingNoClips", "No clips in the themes you follow yet. New ones land here first.")}
            </AppText>
          )
        ) : undefined
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (following.hasNextPage && !following.isFetchingNextPage) void following.fetchNextPage();
      }}
      ListFooterComponent={following.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={(themes.isRefetching || following.isRefetching) && !following.isFetchingNextPage}
      onRefresh={() => {
        void themes.refetch();
        if (followsAny) void following.refetch();
      }}
    />
  );
}
