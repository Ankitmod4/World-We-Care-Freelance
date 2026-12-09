/** One library theme (design): photo hero with Following, then a 2-column clip grid (infinite). */
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useLibraryTheme, useThemeClips } from "@/features/content";
import { ClipTile, useClipGridWidth } from "@/features/content/components/ClipTile";
import { LibraryThemeHero } from "@/features/content/components/LibraryThemeCard";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingMore, LoadingView, Markdown, Page, PageList } from "@/ui";
import type { Content as C } from "@/types/api-types";

function ThemeIntro({ theme, clipTotal }: { theme: C.LibraryThemeDetail; clipTotal: number }) {
  const { spacing, gold } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <LibraryThemeHero theme={theme} clipTotal={clipTotal} />
      {theme.about ? <Markdown text={theme.about} color={gold} /> : null}
    </View>
  );
}

export default function LibraryThemeScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { spacing } = useTheme();
  const t = useT();
  const theme = useLibraryTheme(slug);
  const clips = useThemeClips(theme.data?.id);
  const gap = spacing.md;
  const tile = useClipGridWidth(gap);

  if (!theme.data) {
    return (
      <Page area="library" title={t("mobile.library.title", "Video library")} back>
        {theme.isPending ? (
          <LoadingView />
        ) : isApiError(theme.error) && theme.error.status === 404 ? (
          <EmptyState
            emoji="🔭"
            title={t("mobile.library.themeMissingTitle", "This theme isn't here")}
            message={t("mobile.library.themeMissingMessage", "It may have been retired, or the link is wrong.")}
            actionLabel={t("mobile.library.backToLibrary", "Back to the library")}
            onAction={() => (router.canGoBack() ? router.back() : router.replace("/library"))}
          />
        ) : (
          <ErrorView error={theme.error} onRetry={() => void theme.refetch()} />
        )}
      </Page>
    );
  }

  const th = theme.data;
  return (
    <PageList
      area="library"
      title={th.name}
      back
      intro={<ThemeIntro theme={th} clipTotal={clips.total} />}
      data={clips.clips}
      keyExtractor={(x) => x.id}
      numColumns={2}
      columnWrapperStyle={{ gap }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.lg + 2 }} />}
      renderItem={({ item }) => <ClipTile clip={item} actions={item} width={tile} onPress={() => router.push({ pathname: "/library/clip/[id]", params: { id: item.id, theme: th.slug } })} />}
      ListEmptyComponent={
        clips.isPending ? (
          <LoadingView />
        ) : clips.isError ? (
          <ErrorView error={clips.error} onRetry={() => void clips.refetch()} />
        ) : (
          <EmptyState
            emoji={th.emoji ?? "🎬"}
            title={t("mobile.library.noClipsTitle", "No clips here yet")}
            message={t("mobile.library.noClipsMessage", "New clips for this theme are on their way. Follow it to see them first.")}
          />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (clips.hasNextPage && !clips.isFetchingNextPage) void clips.fetchNextPage();
      }}
      ListFooterComponent={clips.isFetchingNextPage ? <LoadingMore /> : undefined}
      refreshing={(theme.isRefetching || clips.isRefetching) && !clips.isFetchingNextPage}
      onRefresh={() => {
        void theme.refetch();
        void clips.refetch();
      }}
    />
  );
}
