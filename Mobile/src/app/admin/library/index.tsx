import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, libraryAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { statusColors, useArea, useTheme } from "@/theme";
import { Button, EmptyState, ErrorView, LoadingView, PageList, StatusPill } from "@/ui";

export default function AdminLibrary() {
  const { spacing } = useTheme();
  const a = useArea("saved");
  const list = useAdminQuery(adminKey("library"), libraryAdmin.themes);
  const themes = list.data?.themes ?? [];
  const reorder = useAdminMutation((ids: string[]) => libraryAdmin.reorder({ ids }), { success: "Order saved.", invalidate: [["admin", "library"]] });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= themes.length) return;
    const ids = themes.map((t) => t.id);
    const [m] = ids.splice(from, 1);
    if (m === undefined) return;
    ids.splice(to, 0, m);
    reorder.mutate(ids);
  };

  return (
    <PageList
      area="saved"
      title="Library 🎬"
      subtitle={list.data ? `${themes.length} themes · shown to members in this order` : "Themes and video clips"}
      action={{ label: "Theme", icon: "add", onPress: () => router.push("/admin/library/new") }}
      data={themes}
      keyExtractor={(t) => t.id}
      renderItem={({ item: t, index }) => (
        <AdminRow
          title={t.name}
          subtitle={t.tagline}
          pills={
            <>
              <StatusPill label={t.isActive ? "Visible" : "Hidden"} color={t.isActive ? statusColors.success : statusColors.neutral} />
              <StatusPill label={`${t.clipCount} clips`} color={a.color} />
              <StatusPill label={`${t.followerCount} followers`} color={a.second} />
            </>
          }
          meta={`/${t.slug}`}
          imageUrl={t.coverUrl}
          emoji={t.emoji ?? "🎬"}
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/library/[id]", params: { id: t.id } })}
          actions={
            <>
              <Button title="Up" icon="arrow-upward" variant="ghost" size="sm" color={a.text} disabled={index === 0 || reorder.isPending} onPress={() => move(index, index - 1)} accessibilityLabel={`Move ${t.name} up`} />
              <Button title="Down" icon="arrow-downward" variant="ghost" size="sm" color={a.text} disabled={index === themes.length - 1 || reorder.isPending} onPress={() => move(index, index + 1)} accessibilityLabel={`Move ${t.name} down`} />
            </>
          }
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState emoji="🎬" title="No themes yet" message="Create a theme, then add video clips to it." color={a.color} actionLabel="New theme" onAction={() => router.push("/admin/library/new")} />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
