/** One library theme: emoji header, about text, follow, and a 2-column clip grid (infinite). */
import { ActivityIndicator, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { compact, useLibraryTheme, useThemeClips } from "@/features/content";
import { ClipTile, useClipGridWidth } from "@/features/content/components/ClipTile";
import { LibraryFollowButton, useThemeFollow } from "@/features/content/components/LibraryThemeCard";
import { isApiError } from "@/lib/api";
import { useArea, useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, LoadingView, Markdown, Page, PageList, StatTile } from "@/ui";
import type { Content as C } from "@/types/api-types";

function ThemeIntro({ theme, clipTotal }: { theme: C.LibraryThemeDetail; clipTotal: number }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("library");
  const follow = useThemeFollow(theme);
  const emoji = theme.emoji ?? a.emoji;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <LinearGradient
          colors={[a.color, a.deep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: 64, height: 64, borderRadius: radius.xl, alignItems: "center", justifyContent: "center" }}
        >
          <AppText style={{ fontSize: 32, lineHeight: 40 }} accessibilityElementsHidden importantForAccessibility="no">
            {emoji}
          </AppText>
        </LinearGradient>
        <View style={{ flex: 1, gap: spacing.xxs }}>
          {theme.tagline ? (
            <AppText style={{ fontSize: 17, lineHeight: 23, fontWeight: "600", color: a.text }} numberOfLines={3}>
              {theme.tagline}
            </AppText>
          ) : null}
          <View style={{ alignSelf: "flex-start" }}>
            <LibraryFollowButton following={follow.on} pending={follow.pending} onPress={() => void follow.toggle()} name={theme.name} palette={a} />
          </View>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <StatTile emoji="🎬" value={compact(clipTotal || theme.clipCount)} label={(clipTotal || theme.clipCount) === 1 ? "clip" : "clips"} color={a.color} />
        <StatTile emoji="💜" value={compact(follow.count)} label={follow.count === 1 ? "follower" : "followers"} color={a.color} />
      </View>
      {theme.about ? (
        <View style={{ padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Markdown text={theme.about} color={a.text} />
        </View>
      ) : null}
    </View>
  );
}

export default function LibraryThemeScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { spacing } = useTheme();
  const a = useArea("library");
  const theme = useLibraryTheme(slug);
  const clips = useThemeClips(theme.data?.id);
  const gap = spacing.md;
  const tile = useClipGridWidth(gap);

  if (!theme.data) {
    return (
      <Page area="library" title="Video library 🎬" back>
        {theme.isPending ? (
          <LoadingView />
        ) : isApiError(theme.error) && theme.error.status === 404 ? (
          <EmptyState
            emoji="🔭"
            title="This theme isn't here"
            message="It may have been retired, or the link is wrong."
            color={a.color}
            actionLabel="Back to the library"
            onAction={() => (router.canGoBack() ? router.back() : router.replace("/library"))}
          />
        ) : (
          <ErrorView error={theme.error} onRetry={() => void theme.refetch()} />
        )}
      </Page>
    );
  }

  const t = theme.data;
  return (
    <PageList
      area="library"
      title={`${t.name} ${t.emoji ?? a.emoji}`}
      back
      intro={<ThemeIntro theme={t} clipTotal={clips.total} />}
      data={clips.clips}
      keyExtractor={(x) => x.id}
      numColumns={2}
      columnWrapperStyle={{ gap }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.lg }} />}
      renderItem={({ item }) => <ClipTile clip={item} width={tile} onPress={() => router.push({ pathname: "/library/clip/[id]", params: { id: item.id, theme: t.slug } })} />}
      ListEmptyComponent={
        clips.isPending ? (
          <LoadingView />
        ) : clips.isError ? (
          <ErrorView error={clips.error} onRetry={() => void clips.refetch()} />
        ) : (
          <EmptyState emoji={t.emoji ?? a.emoji} title="No clips here yet" message="New clips for this theme are on their way. Follow it to see them first." color={a.color} />
        )
      }
      onEndReachedThreshold={0.5}
      onEndReached={() => {
        if (clips.hasNextPage && !clips.isFetchingNextPage) void clips.fetchNextPage();
      }}
      ListFooterComponent={clips.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
      refreshing={(theme.isRefetching || clips.isRefetching) && !clips.isFetchingNextPage}
      onRefresh={() => {
        void theme.refetch();
        void clips.refetch();
      }}
    />
  );
}
