import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, libraryAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { Button, EmptyState, ErrorView, LoadingView, PageList, StatusPill } from "@/ui";

export default function AdminLibrary() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("saved");
  const list = useAdminQuery(adminKey("library"), libraryAdmin.themes);
  const themes = list.data?.themes ?? [];
  const reorder = useAdminMutation((ids: string[]) => libraryAdmin.reorder({ ids }), { success: t("mobile.admin.libraryOrderSaved", "Order saved."), invalidate: [["admin", "library"]] });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= themes.length) return;
    const ids = themes.map((th) => th.id);
    const [m] = ids.splice(from, 1);
    if (m === undefined) return;
    ids.splice(to, 0, m);
    reorder.mutate(ids);
  };

  return (
    <PageList
      area="saved"
      title={t("mobile.admin.libraryTitle", "Library 🎬")}
      subtitle={
        list.data
          ? t("mobile.admin.libraryThemesCount", "{count} themes · shown to members in this order", { count: t.number(themes.length) })
          : t("mobile.admin.librarySubtitle", "Themes and video clips")
      }
      action={{ label: t("mobile.admin.libraryNewThemeAction", "Theme"), icon: "add", onPress: () => router.push("/admin/library/new") }}
      data={themes}
      keyExtractor={(th) => th.id}
      renderItem={({ item: th, index }) => (
        <AdminRow
          title={th.name}
          subtitle={th.tagline}
          pills={
            <>
              <StatusPill label={th.isActive ? t("mobile.admin.libraryVisible", "Visible") : t("mobile.admin.libraryHidden", "Hidden")} color={th.isActive ? statusColors.success : statusColors.neutral} />
              <StatusPill label={t("mobile.admin.libraryClipsCount", "{count} clips", { count: t.number(th.clipCount) })} color={a.color} />
              <StatusPill label={t("mobile.admin.libraryFollowersCount", "{count} followers", { count: t.number(th.followerCount) })} color={a.second} />
            </>
          }
          meta={`/${th.slug}`}
          imageUrl={th.coverUrl}
          emoji={th.emoji ?? "🎬"}
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/library/[id]", params: { id: th.id } })}
          actions={
            <>
              <Button
                title={t("mobile.admin.libraryMoveUp", "Up")}
                icon="arrow-upward"
                variant="ghost"
                size="sm"
                color={a.text}
                disabled={index === 0 || reorder.isPending}
                onPress={() => move(index, index - 1)}
                accessibilityLabel={t("mobile.admin.libraryMoveUpA11y", "Move {name} up", { name: th.name })}
              />
              <Button
                title={t("mobile.admin.libraryMoveDown", "Down")}
                icon="arrow-downward"
                variant="ghost"
                size="sm"
                color={a.text}
                disabled={index === themes.length - 1 || reorder.isPending}
                onPress={() => move(index, index + 1)}
                accessibilityLabel={t("mobile.admin.libraryMoveDownA11y", "Move {name} down", { name: th.name })}
              />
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
          <EmptyState
            emoji="🎬"
            title={t("mobile.admin.libraryEmptyTitle", "No themes yet")}
            message={t("mobile.admin.libraryEmptyMessage", "Create a theme, then add video clips to it.")}
            color={a.color}
            actionLabel={t("mobile.admin.libraryNewTheme", "New theme")} onAction={() => router.push("/admin/library/new")} />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
