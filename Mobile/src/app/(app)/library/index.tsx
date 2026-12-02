/** Video library: Themes (follow optimistic) | Following (2-column clip grid, infinite). */
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { useFollowingClips, useLibraryThemes } from "@/features/content";
import { ClipTile, useClipGridWidth } from "@/features/content/components/ClipTile";
import { LibraryThemeCard } from "@/features/content/components/LibraryThemeCard";
import { useT } from "@/lib/i18n";
import { areas, useArea, useColorSchemeResolved, useTheme, type AreaName } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, SegmentedControl } from "@/ui";

type Tab = "themes" | "following";

/** Theme art cycles through a few warm area palettes so the list feels lively. */
const ART: readonly AreaName[] = ["library", "saved", "journal", "events", "discover", "articles"];

export default function LibraryScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("library");
  const dark = useColorSchemeResolved() === "dark";
  const [tab, setTab] = useState<Tab>("themes");
  const themes = useLibraryThemes();
  const following = useFollowingClips(tab === "following");
  const gap = spacing.md;
  const tile = useClipGridWidth(gap);

  const followedCount = themes.data?.filter((th) => th.following).length;
  const segmented = (
    <SegmentedControl<Tab>
      options={[
        { value: "themes", label: t("mobile.library.tabThemes", "Themes"), count: themes.data?.length },
        { value: "following", label: t("mobile.library.following", "Following"), count: followedCount },
      ]}
      value={tab}
      onChange={setTab}
      color={a.strong}
      accessibilityLabel={t("mobile.library.tabsA11y", "What to show")}
    />
  );

  const common = {
    area: "library" as const,
    title: t("mobile.library.title", "Video library 🎬"),
    subtitle: t("mobile.library.subtitle", "Short, kind clips to lift your day."),
    controls: segmented,
  };

  if (tab === "following") {
    return (
      <PageList
        key="following"
        {...common}
        data={following.clips}
        keyExtractor={(x) => x.id}
        numColumns={2}
        columnWrapperStyle={{ gap }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.lg }} />}
        renderItem={({ item }) => (
          <ClipTile clip={item} actions={item} width={tile} showTheme onPress={() => router.push({ pathname: "/library/clip/[id]", params: { id: item.id, theme: item.theme.slug } })} />
        )}
        ListEmptyComponent={
          following.isPending ? (
            <LoadingView />
          ) : following.isError ? (
            <ErrorView error={following.error} onRetry={() => void following.refetch()} />
          ) : (
            <EmptyState
              emoji="💜"
              title={t("mobile.library.followingEmptyTitle", "Follow a theme")}
              message={t("mobile.library.followingEmptyMessage", "Clips from the themes you follow show up here, newest first.")}
              color={a.color}
              actionLabel={t("mobile.library.browseThemes", "Browse themes")}
              onAction={() => setTab("themes")}
            />
          )
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (following.hasNextPage && !following.isFetchingNextPage) void following.fetchNextPage();
        }}
        ListFooterComponent={following.isFetchingNextPage ? <ActivityIndicator color={a.color} style={{ margin: spacing.lg }} /> : undefined}
        refreshing={following.isRefetching && !following.isFetchingNextPage}
        onRefresh={() => void following.refetch()}
      />
    );
  }

  return (
    <PageList
      key="themes"
      {...common}
      data={themes.data ?? []}
      keyExtractor={(x) => x.id}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      renderItem={({ item, index }) => {
        const p = areas[ART[index % ART.length] ?? "library"];
        return (
          <LibraryThemeCard
            theme={item}
            palette={{ ...p, text: dark ? p.color : p.strong }}
            onPress={() => router.push({ pathname: "/library/[slug]", params: { slug: item.slug } })}
          />
        );
      }}
      ListEmptyComponent={
        themes.isPending ? (
          <LoadingView />
        ) : themes.isError ? (
          <ErrorView error={themes.error} onRetry={() => void themes.refetch()} />
        ) : (
          <EmptyState
            emoji="🎬"
            title={t("mobile.library.emptyTitle", "The library is being filled")}
            message={t("mobile.library.emptyMessage", "Our team is curating short, positive clips. Check back soon.")}
            color={a.color}
          />
        )
      }
      refreshing={themes.isRefetching}
      onRefresh={() => void themes.refetch()}
    />
  );
}
